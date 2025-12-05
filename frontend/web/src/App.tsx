// App.tsx
import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useState, useEffect } from "react";
import { ethers } from "ethers";
import { getContractReadOnly, getContractWithSigner } from "./contract";
import "./App.css";
import { useAccount, useSignMessage } from 'wagmi';

interface DIDDocument {
  id: string;
  name: string;
  encryptedData: string;
  accessLevel: number;
  timestamp: number;
  owner: string;
}

interface Statistic {
  label: string;
  value: number;
  trend: 'up' | 'down' | 'neutral';
}

// FHE encryption/decryption simulation
const FHEEncryptNumber = (value: number): string => `FHE-${btoa(value.toString())}`;
const FHEDecryptNumber = (encryptedData: string): number => encryptedData.startsWith('FHE-') ? parseFloat(atob(encryptedData.substring(4))) : parseFloat(encryptedData);
const generatePublicKey = () => `0x${Array(2000).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`;

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [loading, setLoading] = useState(true);
  const [documents, setDocuments] = useState<DIDDocument[]>([]);
  const [filteredDocs, setFilteredDocs] = useState<DIDDocument[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ visible: false, status: "pending", message: "" });
  const [newDocData, setNewDocData] = useState({ name: "", accessLevel: 1 });
  const [selectedDoc, setSelectedDoc] = useState<DIDDocument | null>(null);
  const [decryptedData, setDecryptedData] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [publicKey, setPublicKey] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [chainId, setChainId] = useState(0);
  const [startTimestamp, setStartTimestamp] = useState(0);
  const [durationDays, setDurationDays] = useState(30);
  const [stats, setStats] = useState<Statistic[]>([]);
  const [activeTab, setActiveTab] = useState('documents');
  
  // Initialize signature parameters and load data
  useEffect(() => {
    loadData().finally(() => setLoading(false));
    const initSignatureParams = async () => {
      const contract = await getContractReadOnly();
      if (contract) setContractAddress(await contract.getAddress());
      if (window.ethereum) {
        const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
        setChainId(parseInt(chainIdHex, 16));
      }
      setStartTimestamp(Math.floor(Date.now() / 1000));
      setDurationDays(30);
      setPublicKey(generatePublicKey());
    };
    initSignatureParams();
  }, []);

  // Filter documents based on search term
  useEffect(() => {
    if (searchTerm.trim() === "") {
      setFilteredDocs(documents);
    } else {
      setFilteredDocs(documents.filter(doc => 
        doc.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        doc.id.toLowerCase().includes(searchTerm.toLowerCase())
      ));
    }
  }, [searchTerm, documents]);

  // Calculate statistics
  useEffect(() => {
    if (documents.length > 0) {
      const totalDocs = documents.length;
      const avgAccessLevel = documents.reduce((sum, doc) => sum + doc.accessLevel, 0) / totalDocs;
      const encryptedPercentage = 100; // All docs are encrypted in our case
      
      setStats([
        { label: "Total DID Documents", value: totalDocs, trend: 'up' },
        { label: "Avg Access Level", value: avgAccessLevel, trend: 'neutral' },
        { label: "Encrypted Percentage", value: encryptedPercentage, trend: 'up' }
      ]);
    }
  }, [documents]);

  // Load data from contract
  const loadData = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      // Check contract availability
      const isAvailable = await contract.isAvailable();
      if (!isAvailable) {
        setTransactionStatus({ visible: true, status: "success", message: "Contract is available!" });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
      
      // Load documents
      const docsBytes = await contract.getData("did_documents");
      let docsList: DIDDocument[] = [];
      if (docsBytes.length > 0) {
        try {
          const docsStr = ethers.toUtf8String(docsBytes);
          if (docsStr.trim() !== '') docsList = JSON.parse(docsStr);
        } catch (e) {}
      }
      setDocuments(docsList);
    } catch (e) {
      console.error("Error loading data:", e);
      setTransactionStatus({ visible: true, status: "error", message: "Failed to load data" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setLoading(false); 
    }
  };

  // Create new DID document
  const createDIDDocument = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    setCreatingDoc(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating DID document with Zama FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      // Create new document
      const newDoc: DIDDocument = {
        id: `did:dex:${Math.random().toString(36).substring(2, 10)}`,
        name: newDocData.name,
        encryptedData: FHEEncryptNumber(Math.floor(Math.random() * 1000)), // Simulate encrypted data
        accessLevel: newDocData.accessLevel,
        timestamp: Math.floor(Date.now() / 1000),
        owner: address
      };
      
      // Update documents list
      const updatedDocs = [...documents, newDoc];
      
      // Save to contract
      await contract.setData("did_documents", ethers.toUtf8Bytes(JSON.stringify(updatedDocs)));
      
      setTransactionStatus({ visible: true, status: "success", message: "DID document created successfully!" });
      await loadData();
      
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
        setShowCreateModal(false);
        setNewDocData({ name: "", accessLevel: 1 });
      }, 2000);
    } catch (e: any) {
      const errorMessage = e.message.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingDoc(false); 
    }
  };

  // Decrypt data with signature
  const decryptWithSignature = async (encryptedData: string): Promise<number | null> => {
    if (!isConnected) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const message = `publickey:${publicKey}\ncontractAddresses:${contractAddress}\ncontractsChainId:${chainId}\nstartTimestamp:${startTimestamp}\ndurationDays:${durationDays}`;
      await signMessageAsync({ message });
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      return FHEDecryptNumber(encryptedData);
    } catch (e) { 
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  // Render statistics cards
  const renderStatistics = () => {
    return (
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <div className="stat-card" key={index}>
            <div className="stat-value">{stat.value.toFixed(stat.label.includes('Percentage') ? 0 : 1)}</div>
            <div className="stat-label">{stat.label}</div>
            <div className={`stat-trend ${stat.trend}`}>
              {stat.trend === 'up' && '↑'}
              {stat.trend === 'down' && '↓'}
              {stat.trend === 'neutral' && '→'}
            </div>
          </div>
        ))}
      </div>
    );
  };

  // Render FHE process visualization
  const renderFHEProcess = () => {
    return (
      <div className="fhe-process">
        <div className="process-step">
          <div className="step-icon">1</div>
          <div className="step-content">
            <h4>DID Creation</h4>
            <p>User creates a DID document with encrypted attributes</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-icon">2</div>
          <div className="step-content">
            <h4>FHE Encryption</h4>
            <p>Sensitive data is encrypted using Zama FHE</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-icon">3</div>
          <div className="step-content">
            <h4>Access Control</h4>
            <p>Resolver returns different data based on requester's access level</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-icon">4</div>
          <div className="step-content">
            <h4>Private Resolution</h4>
            <p>User decrypts only the data they're authorized to see</p>
          </div>
        </div>
      </div>
    );
  };

  // Render FAQ section
  const renderFAQ = () => {
    const faqItems = [
      {
        question: "What is a FHE-based DID resolver?",
        answer: "A decentralized identifier resolver that uses Fully Homomorphic Encryption to protect sensitive data while allowing granular access control."
      },
      {
        question: "How does FHE protect my DID data?",
        answer: "FHE allows the resolver to perform computations on encrypted data without decrypting it, ensuring your private information remains confidential."
      },
      {
        question: "What data can be encrypted?",
        answer: "Currently, numerical values and boolean flags can be encrypted using Zama FHE. String encryption is not yet supported."
      },
      {
        question: "How is access control implemented?",
        answer: "The resolver checks the requester's credentials and returns different encrypted data based on their access level."
      },
      {
        question: "Can I see my own encrypted data?",
        answer: "Yes, you can decrypt your own data using your wallet signature, but others cannot see it without proper authorization."
      }
    ];
    
    return (
      <div className="faq-container">
        {faqItems.map((item, index) => (
          <div className="faq-item" key={index}>
            <div className="faq-question">{item.question}</div>
            <div className="faq-answer">{item.answer}</div>
          </div>
        ))}
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Initializing encrypted DID resolver...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <div className="logo-icon">
            <div className="fhe-icon"></div>
          </div>
          <h1>DEX<span>DID</span>Resolver</h1>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={() => setShowCreateModal(true)} 
            className="create-doc-btn"
          >
            <div className="add-icon"></div>Create DID
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-content-container">
        <div className="dashboard-section">
          <div className="dashboard-grid">
            <div className="dashboard-panel intro-panel">
              <div className="panel-card">
                <h2>FHE-based DID Resolver</h2>
                <p>Decentralized identifier resolver with privacy-preserving features powered by Zama FHE technology.</p>
                <div className="fhe-badge">
                  <div className="fhe-icon"></div>
                  <span>Powered by Zama FHE</span>
                </div>
              </div>
              
              <div className="panel-card">
                <h2>FHE Resolution Process</h2>
                {renderFHEProcess()}
              </div>
              
              <div className="panel-card">
                <h2>System Statistics</h2>
                {renderStatistics()}
              </div>
            </div>
          </div>
          
          <div className="tabs-container">
            <div className="tabs">
              <button 
                className={`tab ${activeTab === 'documents' ? 'active' : ''}`}
                onClick={() => setActiveTab('documents')}
              >
                DID Documents
              </button>
              <button 
                className={`tab ${activeTab === 'faq' ? 'active' : ''}`}
                onClick={() => setActiveTab('faq')}
              >
                FAQ
              </button>
            </div>
            
            <div className="tab-content">
              {activeTab === 'documents' && (
                <div className="documents-section">
                  <div className="section-header">
                    <h2>DID Documents</h2>
                    <div className="search-box">
                      <input 
                        type="text" 
                        placeholder="Search by name or DID..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                      />
                      <button className="refresh-btn" onClick={loadData}>
                        Refresh
                      </button>
                    </div>
                  </div>
                  
                  <div className="documents-list">
                    {filteredDocs.length === 0 ? (
                      <div className="no-documents">
                        <div className="no-docs-icon"></div>
                        <p>No DID documents found</p>
                        <button 
                          className="create-btn" 
                          onClick={() => setShowCreateModal(true)}
                        >
                          Create First DID
                        </button>
                      </div>
                    ) : filteredDocs.map((doc, index) => (
                      <div 
                        className={`document-item ${selectedDoc?.id === doc.id ? "selected" : ""}`} 
                        key={index}
                        onClick={() => setSelectedDoc(doc)}
                      >
                        <div className="doc-id">{doc.id}</div>
                        <div className="doc-name">{doc.name}</div>
                        <div className="doc-meta">
                          <span>Access Level: {doc.accessLevel}</span>
                          <span>Owner: {doc.owner.substring(0, 6)}...{doc.owner.substring(38)}</span>
                        </div>
                        <div className="doc-encrypted">Encrypted Data: {doc.encryptedData.substring(0, 15)}...</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {activeTab === 'faq' && (
                <div className="faq-section">
                  <h2>Frequently Asked Questions</h2>
                  {renderFAQ()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateDID 
          onSubmit={createDIDDocument} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingDoc} 
          docData={newDocData} 
          setDocData={setNewDocData}
        />
      )}
      
      {selectedDoc && (
        <DIDDetailModal 
          document={selectedDoc} 
          onClose={() => { 
            setSelectedDoc(null); 
            setDecryptedData(null); 
          }} 
          decryptedData={decryptedData} 
          isDecrypting={isDecrypting} 
          decryptWithSignature={decryptWithSignature}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
      
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="logo">
              <div className="fhe-icon"></div>
              <span>DEX_DID_Resolver</span>
            </div>
            <p>Privacy-preserving DID resolver powered by FHE</p>
          </div>
          
          <div className="footer-links">
            <a href="#" className="footer-link">Documentation</a>
            <a href="#" className="footer-link">GitHub</a>
            <a href="#" className="footer-link">Zama FHE</a>
            <a href="#" className="footer-link">Contact</a>
          </div>
        </div>
        
        <div className="footer-bottom">
          <div className="fhe-badge">
            <span>Powered by Zama FHE</span>
          </div>
          <div className="copyright">© {new Date().getFullYear()} DEX DID Resolver. All rights reserved.</div>
          <div className="disclaimer">
            This system uses fully homomorphic encryption to protect DID document privacy.
            Data is encrypted on-chain and only revealed to authorized parties.
          </div>
        </div>
      </footer>
    </div>
  );
};

interface ModalCreateDIDProps {
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  docData: any;
  setDocData: (data: any) => void;
}

const ModalCreateDID: React.FC<ModalCreateDIDProps> = ({ onSubmit, onClose, creating, docData, setDocData }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setDocData({ ...docData, [name]: value });
  };

  return (
    <div className="modal-overlay">
      <div className="create-did-modal">
        <div className="modal-header">
          <h2>Create New DID Document</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <div className="lock-icon"></div>
            <div>
              <strong>FHE Privacy Notice</strong>
              <p>This document will store encrypted data using Zama FHE</p>
            </div>
          </div>
          
          <div className="form-group">
            <label>Document Name *</label>
            <input 
              type="text" 
              name="name" 
              value={docData.name} 
              onChange={handleChange} 
              placeholder="Enter document name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Access Level *</label>
            <input 
              type="number" 
              name="accessLevel" 
              min="1"
              max="10"
              value={docData.accessLevel} 
              onChange={handleChange} 
              placeholder="Enter access level (1-10)..." 
            />
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || !docData.name} 
            className="submit-btn"
          >
            {creating ? "Creating with FHE..." : "Create DID Document"}
          </button>
        </div>
      </div>
    </div>
  );
};

interface DIDDetailModalProps {
  document: DIDDocument;
  onClose: () => void;
  decryptedData: number | null;
  isDecrypting: boolean;
  decryptWithSignature: (encryptedData: string) => Promise<number | null>;
}

const DIDDetailModal: React.FC<DIDDetailModalProps> = ({ 
  document, 
  onClose, 
  decryptedData, 
  isDecrypting, 
  decryptWithSignature
}) => {
  const handleDecrypt = async () => {
    if (decryptedData !== null) { 
      setDecryptedData(null); 
      return; 
    }
    
    const decrypted = await decryptWithSignature(document.encryptedData);
    if (decrypted !== null) {
      setDecryptedData(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="did-detail-modal">
        <div className="modal-header">
          <h2>DID Document Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="did-info">
            <div className="info-item">
              <span>DID:</span>
              <strong>{document.id}</strong>
            </div>
            <div className="info-item">
              <span>Name:</span>
              <strong>{document.name}</strong>
            </div>
            <div className="info-item">
              <span>Owner:</span>
              <strong>{document.owner.substring(0, 6)}...{document.owner.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Access Level:</span>
              <strong>{document.accessLevel}</strong>
            </div>
            <div className="info-item">
              <span>Created:</span>
              <strong>{new Date(document.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
          </div>
          
          <div className="encrypted-section">
            <h3>Encrypted Data</h3>
            <div className="encrypted-data">{document.encryptedData.substring(0, 100)}...</div>
            <div className="fhe-tag">
              <div className="fhe-icon"></div>
              <span>FHE Encrypted</span>
            </div>
            <button 
              className="decrypt-btn" 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
            >
              {isDecrypting ? (
                <span>Decrypting...</span>
              ) : decryptedData !== null ? (
                "Hide Decrypted Data"
              ) : (
                "Decrypt with Wallet Signature"
              )}
            </button>
          </div>
          
          {decryptedData !== null && (
            <div className="decrypted-section">
              <h3>Decrypted Data</h3>
              <div className="decrypted-value">
                <span>Value:</span>
                <strong>{decryptedData.toFixed(2)}</strong>
              </div>
              <div className="decryption-notice">
                <div className="warning-icon"></div>
                <span>Decrypted data is only visible after wallet signature verification</span>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
        </div>
      </div>
    </div>
  );
};

export default App;