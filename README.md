# DEX DID Resolver: Privacy-first Decentralized Identifier Solution

The DEX DID Resolver is a cutting-edge decentralized identifier (DID) resolver that leverages **Zama's Fully Homomorphic Encryption technology** to ensure that users' identity data remains secure and confidential. By dynamically returning encrypted information tailored to the requester's identity, our solution offers a meticulous level of access control on DID data, making it a vital infrastructure for privacy in the decentralized web.

## The Problem: Navigating Privacy in the Decentralized Web

In the evolving landscape of Web3, the need for privacy and user-controlled data sharing has never been more pressing. As decentralized applications (dApps) proliferate, users face significant risks related to their identity information being exposed or misused. Traditional DID resolvers often provide raw data without considering the privacy implications for the user. This lack of granular control can lead to unauthorized access by malicious actors or unwanted exposure of sensitive information.

## The FHE Solution: Empowering Privacy through Advanced Cryptography

The DEX DID Resolver addresses these privacy concerns by utilizing **Zama's open-source libraries**, including the **Concrete** and **TFHE-rs** toolkits. Our implementation allows the resolver to return parts of a DID document encrypted using Fully Homomorphic Encryption (FHE), based upon predefined access policies tailored to each request. By doing so, we can provide varying levels of access to information based on the identity and permissions of the requester, ensuring that user data remains confidential and protected from unauthorized access.

### Key Features

- **Flexible Encryption Options**: The DID document content can be selectively encrypted using FHE, allowing for different layers of information to be shared depending on the context of the request.
- **Granular Access Control**: Our resolver implements an access strategy that determines how much information to reveal based on the requestor's identity, enhancing privacy and security.
- **User Identity Protection**: The architecture of the DEX DID Resolver ensures that users' identity data does not get exposed to unrelated parties, making it a cornerstone of the DID ecosystem's privacy infrastructure.
- **Developer-friendly API**: We provide a robust API for easy integration, allowing developers to seamlessly incorporate DID resolution into their applications while maintaining high privacy standards.

## Technology Stack

The DEX DID Resolver is built using a comprehensive technology stack that prioritizes security and performance:

- **Zama FHE SDK**: The backbone of our confidential computing implementation, enabling advanced cryptographic capabilities.
- **Node.js**: Used for server-side application development and asynchronous event-driven architecture.
- **Hardhat**: A development environment for compiling, deploying, and testing Ethereum smart contracts.

## Directory Structure

Here's an overview of the project structure for the DEX DID Resolver:

```plaintext
DEX_DID_Resolver_Fhe/
│
├── contracts/
│   └── DEX_DID_Resolver.sol
│
├── scripts/
│   └── deploy.js
│
├── test/
│   └── DEX_DID_Resolver_test.js
│
├── package.json
└── README.md
```

## Installation Guide

To set up the DEX DID Resolver, please follow these steps:

1. Ensure you have Node.js installed (version 14.x or newer recommended).
2. Install Hardhat globally:
   ```bash
   npm install -g hardhat
   ```
3. Navigate to the project directory.
4. Run the following command to install necessary dependencies, including Zama FHE libraries:
   ```bash
   npm install
   ```

**Important**: Please refrain from using `git clone` or any repository URLs. Only download the project files as instructed.

## Build & Run Guide

To compile, test, and run the DEX DID Resolver, execute the following commands in your terminal:

1. **Compile the Smart Contracts**:
   ```bash
   npx hardhat compile
   ```
2. **Run Tests**:
   ```bash
   npx hardhat test
   ```
3. **Deploy the Smart Contract**:
   ```bash
   npx hardhat run scripts/deploy.js
   ```

### Example Usage

Here is a simple code snippet demonstrating how to interact with the DEX DID Resolver to resolve a DID document and retrieve encrypted data based on user identity:

```javascript
const { ethers } = require("hardhat");

async function main() {
    const DIDResolver = await ethers.getContractFactory("DEX_DID_Resolver");
    const resolver = await DIDResolver.deploy();
    await resolver.deployed();

    const userPublicKey = "user_public_key_here";
    const did = "did:example:123";

    const encryptedData = await resolver.resolveDID(did, userPublicKey);
    console.log("Retrieved Encrypted Data:", encryptedData);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
```

This snippet initializes the contract and demonstrates how to resolve a DID based on a user's public key, retrieving encrypted data in a safe and controlled manner.

## Acknowledgements

### Powered by Zama

We extend our deepest gratitude to the Zama team for their pioneering work and open-source tools. Their commitment to making confidential blockchain applications feasible has been instrumental in the creation of the DEX DID Resolver. With Zama's technology at our core, we strive to enhance privacy and security within the decentralized ecosystem, paving the way for a more user-centric Web3.

Together, we can build a future where privacy isn't just a feature—it's a foundation.
