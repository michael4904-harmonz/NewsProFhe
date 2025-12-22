import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface NewsletterData {
  id: string;
  title: string;
  encryptedClicks: string;
  publicViews: number;
  publicSubscribers: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue?: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [newsletters, setNewsletters] = useState<NewsletterData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingNewsletter, setCreatingNewsletter] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newNewsletterData, setNewNewsletterData] = useState({ title: "", clicks: "", views: "", subscribers: "", description: "" });
  const [selectedNewsletter, setSelectedNewsletter] = useState<NewsletterData | null>(null);
  const [decryptedClicks, setDecryptedClicks] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVerified, setFilterVerified] = useState(false);
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [realTimeStats, setRealTimeStats] = useState({ totalClicks: 0, totalViews: 0, avgEngagement: 0 });

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting } = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  useEffect(() => {
    calculateRealTimeStats();
  }, [newsletters]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setNewsletters([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const newslettersList: NewsletterData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          newslettersList.push({
            id: businessId,
            title: businessData.name,
            encryptedClicks: businessId,
            publicViews: Number(businessData.publicValue1) || 0,
            publicSubscribers: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setNewsletters(newslettersList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setNewsletters([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const calculateRealTimeStats = () => {
    const totalClicks = newsletters.reduce((sum, n) => sum + (n.isVerified ? (n.decryptedValue || 0) : 0), 0);
    const totalViews = newsletters.reduce((sum, n) => sum + n.publicViews, 0);
    const avgEngagement = newsletters.length > 0 ? totalClicks / totalViews * 100 || 0 : 0;
    
    setRealTimeStats({ totalClicks, totalViews, avgEngagement });
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createNewsletter = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingNewsletter(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating newsletter with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const clickValue = parseInt(newNewsletterData.clicks) || 0;
      const businessId = `newsletter-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, clickValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newNewsletterData.title,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newNewsletterData.views) || 0,
        parseInt(newNewsletterData.subscribers) || 0,
        newNewsletterData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction..." });
      await tx.wait();
      
      setUserHistory(prev => [...prev, `Created newsletter: ${newNewsletterData.title}`]);
      setTransactionStatus({ visible: true, status: "success", message: "Newsletter created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewNewsletterData({ title: "", clicks: "", views: "", subscribers: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingNewsletter(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      setUserHistory(prev => [...prev, `Decrypted newsletter: ${businessData.name}`]);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "System is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      console.error('Check availability failed:', e);
    }
  };

  const filteredNewsletters = newsletters.filter(newsletter => {
    const matchesSearch = newsletter.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         newsletter.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = !filterVerified || newsletter.isVerified;
    return matchesSearch && matchesFilter;
  });

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading encrypted analytics...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>NewsProFHE</h1>
          <p>Private Web3 Newsletter Analytics</p>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailability} 
            className="check-btn"
          >
            Check System
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
          >
            + New Newsletter
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE SDK
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To perform this action:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect wallet using top right button</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM initializes after connection</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Create or decrypt newsletters</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="dashboard-grid">
        <div className="dashboard-section">
          <h2>Analytics Dashboard</h2>
          <div className="stats-grid">
            <div className="stat-card">
              <h3>Total Clicks</h3>
              <div className="stat-value">{realTimeStats.totalClicks}</div>
              <div className="stat-trend">FHE Encrypted</div>
            </div>
            
            <div className="stat-card">
              <h3>Total Views</h3>
              <div className="stat-value">{realTimeStats.totalViews}</div>
              <div className="stat-trend">Public Data</div>
            </div>
            
            <div className="stat-card">
              <h3>Avg Engagement</h3>
              <div className="stat-value">{realTimeStats.avgEngagement.toFixed(1)}%</div>
              <div className="stat-trend">FHE Computed</div>
            </div>
            
            <div className="stat-card">
              <h3>Newsletters</h3>
              <div className="stat-value">{newsletters.length}</div>
              <div className="stat-trend">Total Tracked</div>
            </div>
          </div>
          
          <div className="panel full-width">
            <h3>FHE Encryption Flow</h3>
            <div className="fhe-flow">
              <div className="flow-step">
                <div className="step-icon">1</div>
                <div className="step-content">
                  <h4>Anonymous Tracking</h4>
                  <p>Click data encrypted with FHE</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-icon">2</div>
                <div className="step-content">
                  <h4>On-chain Storage</h4>
                  <p>Encrypted data stored publicly</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-icon">3</div>
                <div className="step-content">
                  <h4>Offline Decryption</h4>
                  <p>Client-side decryption with SDK</p>
                </div>
              </div>
              <div className="flow-arrow">→</div>
              <div className="flow-step">
                <div className="step-icon">4</div>
                <div className="step-content">
                  <h4>Verification</h4>
                  <p>Proof verification on-chain</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="charts-section">
          <h2>Engagement Analytics</h2>
          <div className="charts-container">
            <div className="chart-panel">
              <h3>Click Distribution</h3>
              <div className="chart-placeholder">
                {newsletters.slice(0, 5).map((newsletter, index) => (
                  <div key={index} className="chart-bar-row">
                    <div className="bar-label">{newsletter.title.substring(0, 15)}...</div>
                    <div className="bar-container">
                      <div 
                        className="bar-fill" 
                        style={{ width: `${Math.min(100, (newsletter.publicViews > 0 ? (newsletter.isVerified ? (newsletter.decryptedValue || 0) / newsletter.publicViews * 100 : 0) : 0))}%` }}
                      >
                        <span className="bar-value">
                          {newsletter.isVerified ? (newsletter.decryptedValue || 0) : '🔒'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="chart-panel">
              <h3>Engagement Rate</h3>
              <div className="engagement-matrix">
                {newsletters.slice(0, 4).map((newsletter, index) => {
                  const rate = newsletter.publicViews > 0 
                    ? (newsletter.isVerified ? (newsletter.decryptedValue || 0) / newsletter.publicViews * 100 : 0) 
                    : 0;
                  return (
                    <div key={index} className="engagement-cell">
                      <div className="cell-header">{newsletter.title.substring(0, 10)}...</div>
                      <div className="cell-value">{rate.toFixed(1)}%</div>
                      <div className={`cell-status ${newsletter.isVerified ? 'verified' : 'encrypted'}`}>
                        {newsletter.isVerified ? '✅' : '🔒'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        
        <div className="newsletters-section">
          <div className="section-header">
            <h2>Newsletter Analytics</h2>
            <div className="header-actions">
              <div className="search-container">
                <input 
                  type="text" 
                  placeholder="Search newsletters..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
              </div>
              <div className="filter-toggle">
                <label>
                  <input 
                    type="checkbox" 
                    checked={filterVerified}
                    onChange={(e) => setFilterVerified(e.target.checked)}
                  />
                  Verified Only
                </label>
              </div>
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          {!isConnected && (
            <div className="view-only-notice">
              <div className="notice-icon">👀</div>
              <div className="notice-content">
                <h4>View Only Mode</h4>
                <p>Connect wallet to enable:</p>
                <ul>
                  <li>• Create newsletters with FHE encryption</li>
                  <li>• Decrypt and verify on-chain data</li>
                  <li>• Full analytics access</li>
                </ul>
              </div>
            </div>
          )}
          
          <div className="newsletters-list">
            {filteredNewsletters.length === 0 ? (
              <div className="no-newsletters">
                <p>No newsletters found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                  title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
                >
                  {!isConnected ? "Connect Wallet" : "Create First Newsletter"}
                </button>
              </div>
            ) : filteredNewsletters.map((newsletter, index) => (
              <div 
                className={`newsletter-item ${selectedNewsletter?.id === newsletter.id ? "selected" : ""} ${newsletter.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedNewsletter(newsletter)}
              >
                <div className="newsletter-title">{newsletter.title}</div>
                <div className="newsletter-meta">
                  <span>Views: {newsletter.publicViews}</span>
                  <span>Subscribers: {newsletter.publicSubscribers}</span>
                  <span>Date: {new Date(newsletter.timestamp * 1000).toLocaleDateString()}</span>
                </div>
                <div className="newsletter-status">
                  Status: {newsletter.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                  {newsletter.isVerified && newsletter.decryptedValue !== undefined && (
                    <span className="verified-clicks">Clicks: {newsletter.decryptedValue}</span>
                  )}
                </div>
                <div className="newsletter-creator">Creator: {newsletter.creator.substring(0, 6)}...{newsletter.creator.substring(38)}</div>
              </div>
            ))}
          </div>
        </div>
        
        <div className="history-section">
          <h2>User History</h2>
          <div className="history-list">
            {userHistory.length === 0 ? (
              <div className="empty-history">No history yet</div>
            ) : (
              userHistory.slice(-5).reverse().map((item, index) => (
                <div key={index} className="history-item">{item}</div>
              ))
            )}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateNewsletter 
          onSubmit={createNewsletter} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingNewsletter} 
          newsletterData={newNewsletterData} 
          setNewsletterData={setNewNewsletterData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedNewsletter && (
        <NewsletterDetailModal 
          newsletter={selectedNewsletter} 
          onClose={() => { 
            setSelectedNewsletter(null); 
            setDecryptedClicks(null); 
          }} 
          decryptedClicks={decryptedClicks} 
          setDecryptedClicks={setDecryptedClicks} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedNewsletter.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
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
    </div>
  );
};

const ModalCreateNewsletter: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  newsletterData: any;
  setNewsletterData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, newsletterData, setNewsletterData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'clicks' || name === 'views' || name === 'subscribers') {
      const intValue = value.replace(/[^\d]/g, '');
      setNewsletterData({ ...newsletterData, [name]: intValue });
    } else {
      setNewsletterData({ ...newsletterData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-newsletter-modal">
        <div className="modal-header">
          <h2>New Newsletter Analytics</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE Encryption</strong>
            <p>Click data encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Newsletter Title *</label>
            <input 
              type="text" 
              name="title" 
              value={newsletterData.title} 
              onChange={handleChange} 
              placeholder="Enter title..." 
            />
          </div>
          
          <div className="form-group">
            <label>Total Clicks (Integer only) *</label>
            <input 
              type="number" 
              name="clicks" 
              value={newsletterData.clicks} 
              onChange={handleChange} 
              placeholder="Enter clicks..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          
          <div className="form-group">
            <label>Total Views *</label>
            <input 
              type="number" 
              min="0" 
              name="views" 
              value={newsletterData.views} 
              onChange={handleChange} 
              placeholder="Enter views..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
          
          <div className="form-group">
            <label>Subscribers *</label>
            <input 
              type="number" 
              min="0" 
              name="subscribers" 
              value={newsletterData.subscribers} 
              onChange={handleChange} 
              placeholder="Enter subscribers..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
          
          <div className="form-group">
            <label>Description</label>
            <textarea 
              name="description" 
              value={newsletterData.description} 
              onChange={handleChange} 
              placeholder="Enter description..." 
              rows={3}
            />
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !newsletterData.title || !newsletterData.clicks || !newsletterData.views || !newsletterData.subscribers} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Create Analytics"}
          </button>
        </div>
      </div>
    </div>
  );
};

const NewsletterDetailModal: React.FC<{
  newsletter: NewsletterData;
  onClose: () => void;
  decryptedClicks: number | null;
  setDecryptedClicks: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ newsletter, onClose, decryptedClicks, setDecryptedClicks, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) return;
    if (!isFhevmInitialized) return;
    if (decryptedClicks !== null) { 
      setDecryptedClicks(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedClicks(decrypted);
    }
  };

  const engagementRate = newsletter.publicViews > 0 
    ? ((newsletter.isVerified ? (newsletter.decryptedValue || 0) : (decryptedClicks || 0)) / newsletter.publicViews * 100) 
    : 0;

  return (
    <div className="modal-overlay">
      <div className="newsletter-detail-modal">
        <div className="modal-header">
          <h2>Analytics Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="newsletter-info">
            <div className="info-item">
              <span>Title:</span>
              <strong>{newsletter.title}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{newsletter.creator.substring(0, 6)}...{newsletter.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Date Created:</span>
              <strong>{new Date(newsletter.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Public Views:</span>
              <strong>{newsletter.publicViews}</strong>
            </div>
            <div className="info-item">
              <span>Subscribers:</span>
              <strong>{newsletter.publicSubscribers}</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>FHE Encrypted Data</h3>
            
            <div className="data-row">
              <div className="data-label">Total Clicks:</div>
              <div className="data-value">
                {newsletter.isVerified && newsletter.decryptedValue !== undefined ? 
                  `${newsletter.decryptedValue} (Verified)` : 
                  decryptedClicks !== null ? 
                  `${decryptedClicks} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing"
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(newsletter.isVerified || decryptedClicks !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : newsletter.isVerified ? (
                    "✅ Verified"
                  ) : decryptedClicks !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="engagement-metric">
              <div className="metric-label">Engagement Rate:</div>
              <div className="metric-value">{engagementRate.toFixed(1)}%</div>
              <div className={`metric-status ${newsletter.isVerified || decryptedClicks !== null ? 'calculated' : 'encrypted'}`}>
                {newsletter.isVerified || decryptedClicks !== null ? '✅' : '🔒'}
              </div>
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Decryption Process</strong>
                <p>Click data is encrypted on-chain. Click "Verify Decryption" for offline decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required</p>
                )}
                {isConnected && !isFhevmInitialized && (
                  <p className="fhe-warning">⚠️ FHEVM initializing...</p>
                )}
              </div>
            </div>
          </div>
          
          {(newsletter.isVerified || decryptedClicks !== null) && (
            <div className="analysis-section">
              <h3>Performance Analysis</h3>
              <div className="analysis-grid">
                <div className="analysis-item">
                  <div className="analysis-label">CTR</div>
                  <div className="analysis-value">{engagementRate.toFixed(1)}%</div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Per Subscriber</div>
                  <div className="analysis-value">
                    {(newsletter.publicSubscribers > 0 
                      ? (newsletter.isVerified ? (newsletter.decryptedValue || 0) : (decryptedClicks || 0)) / newsletter.publicSubscribers 
                      : 0).toFixed(2)}
                  </div>
                </div>
                <div className="analysis-item">
                  <div className="analysis-label">Per View</div>
                  <div className="analysis-value">
                    {(newsletter.publicViews > 0 
                      ? (newsletter.isVerified ? (newsletter.decryptedValue || 0) : (decryptedClicks || 0)) / newsletter.publicViews 
                      : 0).toFixed(3)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!newsletter.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;