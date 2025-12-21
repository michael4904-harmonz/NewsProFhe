pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract NewsProFhe is ZamaEthereumConfig {
    
    struct NewsletterData {
        string newsletterId;            
        euint32 encryptedEngagement;    
        uint256 publicMetric1;          
        uint256 publicMetric2;          
        string contentHash;             
        address creator;                
        uint256 timestamp;              
        uint32 decryptedEngagement;     
        bool isVerified;                
    }
    

    mapping(string => NewsletterData) public newsletterData;
    
    string[] public newsletterIds;
    
    event NewsletterDataCreated(string indexed newsletterId, address indexed creator);
    event EngagementDecrypted(string indexed newsletterId, uint32 decryptedEngagement);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createNewsletterData(
        string calldata newsletterId,
        externalEuint32 encryptedEngagement,
        bytes calldata inputProof,
        uint256 publicMetric1,
        uint256 publicMetric2,
        string calldata contentHash
    ) external {
        require(bytes(newsletterData[newsletterId].newsletterId).length == 0, "Newsletter data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedEngagement, inputProof)), "Invalid encrypted input");
        
        newsletterData[newsletterId] = NewsletterData({
            newsletterId: newsletterId,
            encryptedEngagement: FHE.fromExternal(encryptedEngagement, inputProof),
            publicMetric1: publicMetric1,
            publicMetric2: publicMetric2,
            contentHash: contentHash,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedEngagement: 0,
            isVerified: false
        });
        
        FHE.allowThis(newsletterData[newsletterId].encryptedEngagement);
        
        FHE.makePubliclyDecryptable(newsletterData[newsletterId].encryptedEngagement);
        
        newsletterIds.push(newsletterId);
        
        emit NewsletterDataCreated(newsletterId, msg.sender);
    }
    
    function verifyEngagementDecryption(
        string calldata newsletterId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(newsletterData[newsletterId].newsletterId).length > 0, "Newsletter data does not exist");
        require(!newsletterData[newsletterId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(newsletterData[newsletterId].encryptedEngagement);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        newsletterData[newsletterId].decryptedEngagement = decodedValue;
        newsletterData[newsletterId].isVerified = true;
        
        emit EngagementDecrypted(newsletterId, decodedValue);
    }
    
    function getEncryptedEngagement(string calldata newsletterId) external view returns (euint32) {
        require(bytes(newsletterData[newsletterId].newsletterId).length > 0, "Newsletter data does not exist");
        return newsletterData[newsletterId].encryptedEngagement;
    }
    
    function getNewsletterData(string calldata newsletterId) external view returns (
        string memory newsletterIdValue,
        uint256 publicMetric1,
        uint256 publicMetric2,
        string memory contentHash,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedEngagement
    ) {
        require(bytes(newsletterData[newsletterId].newsletterId).length > 0, "Newsletter data does not exist");
        NewsletterData storage data = newsletterData[newsletterId];
        
        return (
            data.newsletterId,
            data.publicMetric1,
            data.publicMetric2,
            data.contentHash,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedEngagement
        );
    }
    
    function getAllNewsletterIds() external view returns (string[] memory) {
        return newsletterIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}