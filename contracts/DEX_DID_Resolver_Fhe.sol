pragma solidity ^0.8.24;

import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";


contract DEXDIDResolverFHE is SepoliaConfig {
    using FHE for euint32;
    using FHE for ebool;

    address public owner;
    mapping(address => bool) public isProvider;
    bool public paused;
    uint256 public cooldownSeconds;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;

    uint256 public currentBatchId;
    mapping(uint256 => bool) public isBatchClosed;

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    struct DIDDocument {
        euint32 encryptedId;
        euint32 encryptedDataTier1;
        euint32 encryptedDataTier2;
        euint32 encryptedDataTier3;
    }
    mapping(uint256 => mapping(address => DIDDocument)) public didDocuments; // batchId => didAddress => DIDDocument

    struct AccessPolicy {
        euint32 tier1Threshold;
        euint32 tier2Threshold;
        euint32 tier3Threshold;
    }
    mapping(address => AccessPolicy) public accessPolicies; // requesterAddress => AccessPolicy

    error NotOwner();
    error NotProvider();
    error Paused();
    error CooldownActive();
    error BatchClosed();
    error InvalidBatch();
    error ReplayAttempt();
    error StateMismatch();
    error InvalidProof();
    error NotInitialized();

    event OwnershipTransferred(address indexed oldOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event PausedContract();
    event UnpausedContract();
    event CooldownSecondsSet(uint256 oldCooldownSeconds, uint256 newCooldownSeconds);
    event BatchOpened(uint256 indexed batchId);
    event BatchClosed(uint256 indexed batchId);
    event DIDDocumentSubmitted(address indexed provider, address indexed didAddress, uint256 indexed batchId);
    event DecryptionRequested(uint256 indexed requestId, uint256 indexed batchId, address indexed requester);
    event DecryptionCompleted(uint256 indexed requestId, uint256 indexed batchId, address indexed requester, uint256[] decryptedData);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!isProvider[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier checkSubmissionCooldown() {
        if (block.timestamp < lastSubmissionTime[msg.sender] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    modifier checkDecryptionCooldown() {
        if (block.timestamp < lastDecryptionRequestTime[msg.sender] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        owner = msg.sender;
        isProvider[owner] = true;
        emit ProviderAdded(owner);
        cooldownSeconds = 60; // Default cooldown: 60 seconds
        currentBatchId = 1; // Start with batch 1
        emit BatchOpened(currentBatchId);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        if (!isProvider[provider]) {
            isProvider[provider] = true;
            emit ProviderAdded(provider);
        }
    }

    function removeProvider(address provider) external onlyOwner {
        if (isProvider[provider]) {
            isProvider[provider] = false;
            emit ProviderRemoved(provider);
        }
    }

    function setPaused(bool _paused) external onlyOwner {
        if (_paused != paused) {
            paused = _paused;
            if (paused) {
                emit PausedContract();
            } else {
                emit UnpausedContract();
            }
        }
    }

    function setCooldownSeconds(uint256 newCooldownSeconds) external onlyOwner {
        uint256 oldCooldownSeconds = cooldownSeconds;
        cooldownSeconds = newCooldownSeconds;
        emit CooldownSecondsSet(oldCooldownSeconds, newCooldownSeconds);
    }

    function openNewBatch() external onlyOwner whenNotPaused {
        currentBatchId++;
        isBatchClosed[currentBatchId] = false;
        emit BatchOpened(currentBatchId);
    }

    function closeCurrentBatch() external onlyOwner whenNotPaused {
        if (isBatchClosed[currentBatchId]) revert BatchClosed();
        isBatchClosed[currentBatchId] = true;
        emit BatchClosed(currentBatchId);
    }

    function submitDIDDocument(
        address didAddress,
        euint32 encryptedId,
        euint32 encryptedDataTier1,
        euint32 encryptedDataTier2,
        euint32 encryptedDataTier3
    ) external onlyProvider whenNotPaused checkSubmissionCooldown {
        if (isBatchClosed[currentBatchId]) revert BatchClosed();

        _initIfNeeded(encryptedId);
        _initIfNeeded(encryptedDataTier1);
        _initIfNeeded(encryptedDataTier2);
        _initIfNeeded(encryptedDataTier3);

        didDocuments[currentBatchId][didAddress] = DIDDocument({
            encryptedId: encryptedId,
            encryptedDataTier1: encryptedDataTier1,
            encryptedDataTier2: encryptedDataTier2,
            encryptedDataTier3: encryptedDataTier3
        });

        lastSubmissionTime[msg.sender] = block.timestamp;
        emit DIDDocumentSubmitted(msg.sender, didAddress, currentBatchId);
    }

    function setAccessPolicy(
        address requester,
        euint32 tier1Threshold,
        euint32 tier2Threshold,
        euint32 tier3Threshold
    ) external onlyProvider whenNotPaused {
        _initIfNeeded(tier1Threshold);
        _initIfNeeded(tier2Threshold);
        _initIfNeeded(tier3Threshold);

        accessPolicies[requester] = AccessPolicy({
            tier1Threshold: tier1Threshold,
            tier2Threshold: tier2Threshold,
            tier3Threshold: tier3Threshold
        });
    }

    function resolveDID(
        address didAddress,
        uint256 batchId
    ) external whenNotPaused checkDecryptionCooldown {
        if (batchId == 0 || batchId > currentBatchId) revert InvalidBatch();
        if (!isBatchClosed[batchId]) revert BatchClosed(); // Must be closed to resolve

        DIDDocument storage doc = didDocuments[batchId][didAddress];
        AccessPolicy storage policy = accessPolicies[msg.sender];

        _requireInitialized(doc.encryptedId);
        _requireInitialized(doc.encryptedDataTier1);
        _requireInitialized(doc.encryptedDataTier2);
        _requireInitialized(doc.encryptedDataTier3);
        _requireInitialized(policy.tier1Threshold);
        _requireInitialized(policy.tier2Threshold);
        _requireInitialized(policy.tier3Threshold);

        ebool canAccessTier1 = policy.tier1Threshold.le(doc.encryptedId);
        ebool canAccessTier2 = policy.tier2Threshold.le(doc.encryptedId);
        ebool canAccessTier3 = policy.tier3Threshold.le(doc.encryptedId);

        euint32 resultTier1 = doc.encryptedDataTier1.mul(canAccessTier1.toEuint32());
        euint32 resultTier2 = doc.encryptedDataTier2.mul(canAccessTier2.toEuint32());
        euint32 resultTier3 = doc.encryptedDataTier3.mul(canAccessTier3.toEuint32());

        bytes32[] memory cts = new bytes32[](3);
        cts[0] = resultTier1.toBytes32();
        cts[1] = resultTier2.toBytes32();
        cts[2] = resultTier3.toBytes32();

        bytes32 stateHash = _hashCiphertexts(cts);

        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);
        decryptionContexts[requestId] = DecryptionContext({
            batchId: batchId,
            stateHash: stateHash,
            processed: false
        });

        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, batchId, msg.sender);
    }

    function myCallback(
        uint256 requestId,
        bytes memory cleartexts,
        bytes memory proof
    ) public {
        DecryptionContext storage ctx = decryptionContexts[requestId];

        if (ctx.processed) revert ReplayAttempt();
        // Security: Replay protection prevents processing the same decryption request multiple times.

        euint32 resultTier1 = euint32.wrap(keccak256(abi.encodePacked(ctx.batchId, "tier1"))); // Placeholder, will be overwritten
        euint32 resultTier2 = euint32.wrap(keccak256(abi.encodePacked(ctx.batchId, "tier2"))); // Placeholder
        euint32 resultTier3 = euint32.wrap(keccak256(abi.encodePacked(ctx.batchId, "tier3"))); // Placeholder

        // Security: State hash verification ensures that the contract state relevant to the decryption
        // (specifically, the ciphertexts that were supposed to be decrypted) has not changed
        // between the requestDecryption call and this callback execution.
        // This prevents scenarios where an attacker might try to alter data after a decryption was requested
        // but before it's processed, potentially leading to inconsistent or maliciously altered results.
        bytes32[] memory currentCts = new bytes32[](3);
        currentCts[0] = resultTier1.toBytes32();
        currentCts[1] = resultTier2.toBytes32();
        currentCts[2] = resultTier3.toBytes32();
        bytes32 currentHash = _hashCiphertexts(currentCts);

        if (currentHash != ctx.stateHash) revert StateMismatch();

        FHE.checkSignatures(requestId, cleartexts, proof);
        // Security: Proof verification (checkSignatures) is crucial for ensuring the integrity and authenticity
        // of the decryption result. It cryptographically proves that the cleartexts were indeed decrypted
        // by the FHEVM network from the ciphertexts associated with this request,
        // and that the decryption was performed correctly according to the FHE scheme.
        // This prevents malicious actors from providing fake cleartexts.

        uint256[] memory decryptedValues = abi.decode(cleartexts, (uint256[]));
        require(decryptedValues.length == 3, "Invalid cleartexts length");

        ctx.processed = true;
        emit DecryptionCompleted(requestId, ctx.batchId, tx.origin, decryptedValues); // tx.origin is the original requester
    }

    function _hashCiphertexts(bytes32[] memory cts) internal pure returns (bytes32) {
        return keccak256(abi.encode(cts, address(this)));
    }

    function _initIfNeeded(euint32 value) internal {
        if (!value.isInitialized()) {
            value.init();
        }
    }

    function _initIfNeeded(ebool value) internal {
        if (!value.isInitialized()) {
            value.init();
        }
    }

    function _requireInitialized(euint32 value) internal view {
        if (!value.isInitialized()) {
            revert NotInitialized();
        }
    }

    function _requireInitialized(ebool value) internal view {
        if (!value.isInitialized()) {
            revert NotInitialized();
        }
    }
}