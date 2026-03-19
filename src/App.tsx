import { useState, useEffect } from 'react';
import { DragDropZone } from './components/DragDropZone';
import { Loader } from './components/Loader';
import { ListingDashboard } from './components/ListingDashboard';
import { SettingsModal } from './components/SettingsModal';
import { InventoryView } from './components/InventoryView';
import { ExtensionInstallModal } from './components/ExtensionInstallModal';
import { OrdersDashboard } from './components/OrdersDashboard';
import type { VintedOrder } from './components/OrdersDashboard';
import type { InventoryItem } from './components/InventoryView';
import type { AppSettings } from './components/SettingsModal';
import { generateListing } from './services/aiService';
import type { EnhancementResponse, VintedListing } from './services/aiService';
import { useToast } from './components/Toast';
import { useConfirm } from './components/ConfirmModal';
import { AuthModal } from './components/AuthModal';
import { supabase, isSupabaseConfigured } from './services/supabaseClient';
import type { Session } from '@supabase/supabase-js';
import './index.css';

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: localStorage.getItem('GEMINI_API_KEY') || '',
  photoroomApiKey: 'sandbox_sk_pr_default_107d4628a9d328e78fbce424565e30ea652cd039',
  toneOfVoice: 'Professional vintage & streetwear reseller',
  customFooter: '',
  currency: 'GBP',
};

type AppState = 'upload' | 'processing' | 'dashboard' | 'inventory' | 'orders';
type ExtensionStatus = 'detecting' | 'connected' | 'failed';

function App() {
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [appState, setAppState] = useState<AppState>('inventory');
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([]);
  const [aiResponse, setAiResponse] = useState<EnhancementResponse | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [extensionStatus, setExtensionStatus] = useState<ExtensionStatus>('detecting');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [orders, setOrders] = useState<VintedOrder[]>([]);
  const [isFetchingOrders, setIsFetchingOrders] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  
  // Bulk Upload State
  const [uploadQueue, setUploadQueue] = useState<string[][]>([]);
  const [batchInfo, setBatchInfo] = useState<{current: number; total: number} | null>(null);

  // Initialize Auth Session
  useEffect(() => {
    if (supabase) {
      supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
        setSession(currentSession);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, currentSession) => {
        setSession(currentSession);
      });

      return () => subscription.unsubscribe();
    }
  }, []);

  // Load saved settings and inventory
  useEffect(() => {
    const fetchCloudData = async () => {
      if (!session || !supabase) return;

      try {
        // Fetch settings
        const { data: settingsData } = await supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', session.user.id)
          .single();

        if (settingsData) {
          setAppSettings({
            apiKey: settingsData.gemini_key || '',
            photoroomApiKey: settingsData.photoroom_key || 'sandbox_sk_pr_default_107d4628a9d328e78fbce424565e30ea652cd039',
            toneOfVoice: settingsData.tone_of_voice || 'Professional vintage & streetwear reseller',
            customFooter: settingsData.custom_footer || '',
            currency: settingsData.currency || 'GBP',
          });
        }

        // Fetch inventory
        const { data: inventoryData } = await supabase
          .from('inventory')
          .select('*')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false });

        if (inventoryData) {
          const parsedInventory = inventoryData.map(item => ({
            id: item.id,
            dateAdded: new Date(item.created_at).getTime(),
            images: item.images || [],
            listingData: item.listing_data,
            published: item.published || false
          }));
          setInventory(parsedInventory);
        }

        // Fetch orders
        const { data: ordersData } = await supabase
          .from('orders')
          .select('*')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false });

        if (ordersData) {
          const parsedOrders: VintedOrder[] = ordersData.map(o => ({
            id: o.vinted_order_id,
            title: o.item_title,
            buyer: o.buyer_name,
            price: o.price || '',
            status: o.status,
            imageUrl: o.image_url || '',
            labelUrl: o.shipping_label_url || ''
          }));
          setOrders(parsedOrders);
        }
      } catch (err) {
        console.error('Failed to fetch cloud data', err);
        toast('Failed to sync cloud data.', 'error');
      }
    };

    if (session) {
      fetchCloudData();
    } else {
      const savedSettings = localStorage.getItem('APP_SETTINGS');
      const savedKey = localStorage.getItem('GEMINI_API_KEY');
      const savedInventory = localStorage.getItem('VINTED_AI_INVENTORY');

      if (savedSettings) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAppSettings({ ...JSON.parse(savedSettings), apiKey: savedKey || '' });
      } else if (savedKey) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAppSettings(prev => ({ ...prev, apiKey: savedKey }));
      }

      if (savedInventory) {
        try {
          setInventory(JSON.parse(savedInventory));
        } catch (e) {
          console.error('Failed to parse inventory', e);
        }
      }
    }
  }, [session, toast]);

  // Detect Chrome extension via DOM attribute or CustomEvent
  useEffect(() => {
    if (document.documentElement.getAttribute('data-vinted-ai-extension') === 'true') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExtensionStatus('connected');
      return;
    }

    const handler = () => {
      console.log('[App] Extension connected!');
      setExtensionStatus('connected');
    };
    document.addEventListener('VINTED_AI_EXTENSION_READY', handler);

    const timeout = setTimeout(() => {
      setExtensionStatus(prev => (prev === 'detecting' ? 'failed' : prev));
    }, 3000);

    return () => {
      document.removeEventListener('VINTED_AI_EXTENSION_READY', handler);
      clearTimeout(timeout);
    };
  }, []);

  // Persist inventory to localStorage (if local)
  useEffect(() => {
    if (!session) {
      localStorage.setItem('VINTED_AI_INVENTORY', JSON.stringify(inventory));
    }
  }, [inventory, session]);

  // Listen for Orders from Extension
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.source !== window || !event.data) return;
      if (event.data.type === 'VINTED_AI_ORDERS_RESULT') {
        const fetchedOrders = event.data.payload || [];
        setOrders(fetchedOrders);
        setIsFetchingOrders(false);
        toast('Orders synced successfully!', 'success');

        if (session && supabase) {
          try {
            const upsertData = fetchedOrders.map((o: VintedOrder) => ({
              user_id: session.user.id,
              vinted_order_id: o.id,
              buyer_name: o.buyer,
              item_title: o.title,
              status: o.status,
              shipping_label_url: o.labelUrl,
              image_url: o.imageUrl,
              price: o.price
            }));
            await supabase.from('orders').upsert(upsertData, { onConflict: 'vinted_order_id' });
          } catch (err) {
            console.error('Failed to sync orders to cloud', err);
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [session, toast]);

  const fetchOrders = () => {
    setIsFetchingOrders(true);
    window.postMessage({ type: 'VINTED_AI_FETCH_ORDERS' }, '*');
    
    // Fallback timeout in case extension fails or is not installed properly
    setTimeout(() => {
      setIsFetchingOrders(prev => {
        if (prev) {
          toast('Sync timed out. Is the extension active?', 'error');
          return false;
        }
        return prev;
      });
    }, 15000);
  };

  const handleImagesSelected = async (urls: string[]) => {
    setUploadQueue(prev => [...prev, urls]);
  };

  const processUploadQueue = async () => {
    if (!appSettings.apiKey) {
      toast('Please configure your Gemini API Key in Settings first.', 'error');
      setIsSettingsOpen(true);
      return;
    }

    if (uploadQueue.length === 0) return;

    setAiError(null);
    setAppState('processing');
    setBatchInfo({ current: 1, total: uploadQueue.length });

    const newInventoryItems: InventoryItem[] = [];
    let hasError = false;

    for (let i = 0; i < uploadQueue.length; i++) {
      setBatchInfo({ current: i + 1, total: uploadQueue.length });
      try {
        const urls = uploadQueue[i];
        // Use true for regeneration flag randomly? No, standard generation.
        const response = await generateListing(urls, appSettings);
        
        const newItem: InventoryItem = {
          id: Date.now().toString() + '-' + i,
          dateAdded: Date.now(),
          images: urls,
          listingData: response.listingDetails,
          published: false
        };
        newInventoryItems.push(newItem);
        
        // Save iteratively
        setInventory(prev => [newItem, ...prev]);

        if (session && supabase) {
          try {
             await supabase.from('inventory').insert({
               id: newItem.id,
               user_id: session.user.id,
               images: newItem.images,
               listing_data: newItem.listingData,
               published: false
             });
          } catch (e) {
             console.error("Bulk sync failed for item", e);
          }
        }
      } catch (error: unknown) {
        console.error(`AI flow failed for item ${i + 1}:`, error);
        const msg = error instanceof Error ? error.message : String(error);
        if (uploadQueue.length === 1) {
          setAiError(msg || 'Failed to process images. Please check your API key and try again.');
          hasError = true;
          break;
        } else {
          toast(`Item ${i + 1} Failed: ${msg}`, 'error');
        }
      }
    }

    setBatchInfo(null);
    setUploadQueue([]);

    if (hasError) return;

    if (newInventoryItems.length === 1 && uploadQueue.length === 1) {
       setImagePreviewUrls(newInventoryItems[0].images);
       setAiResponse({ listingDetails: newInventoryItems[0].listingData });
       setAppState('dashboard');
       toast('Listing generated successfully!', 'success');
    } else if (newInventoryItems.length > 0) {
       setAppState('inventory');
       toast(`Successfully drafted ${newInventoryItems.length} items!`, 'success');
    } else {
       setAppState('upload');
    }
  };

  const handleRegenerate = async () => {
    if (!appSettings.apiKey || imagePreviewUrls.length === 0) return;
    
    setAiError(null);
    setAppState('processing');
    
    try {
      // Pass true for isRegeneration to get a slightly varied prompt
      const response = await generateListing(imagePreviewUrls, appSettings, true);
      setAiResponse(response);
      setAppState('dashboard');
      toast('Listing regenerated successfully!', 'success');
    } catch (error: unknown) {
      console.error('AI regeneration failed:', error);
      const msg = error instanceof Error ? error.message : String(error);
      setAiError(msg || 'Failed to regenerate listing. Please try again.');
      setAppState('dashboard'); // Go back to dashboard on failure so they don't lose current state
    }
  };

  const retryUpload = () => {
    setAiError(null);
    setImagePreviewUrls([]);
    setUploadQueue([]);
    setAiResponse(null);
    setAppState('upload');
  };

  const resetFlow = async (savedData: VintedListing | null = null, images: string[] = []) => {
    if (savedData && images.length > 0) {
      const newItem: InventoryItem = {
        id: Date.now().toString(),
        dateAdded: Date.now(),
        images,
        listingData: savedData,
        published: false
      };
      
      setInventory(prev => [newItem, ...prev]);
      toast('Item saved to inventory!', 'success');

      if (session && supabase) {
        try {
          await supabase.from('inventory').insert({
            id: newItem.id,
            user_id: session.user.id,
            images: newItem.images,
            listing_data: newItem.listingData,
            published: false
          });
        } catch (err) {
          console.error('Failed to cloud sync item', err);
        }
      }
    }
    setImagePreviewUrls([]);
    setAiResponse(null);
    setAppState('inventory');
  };

  const viewInventoryItem = (item: InventoryItem) => {
    setImagePreviewUrls(item.images);
    setAiResponse({ listingDetails: item.listingData });
    setAppState('dashboard');
  };

  const togglePublished = async (id: string) => {
    const target = inventory.find(i => i.id === id);
    const newPublished = !target?.published;

    setInventory(prev =>
      prev.map(item =>
        item.id === id ? { ...item, published: newPublished } : item
      )
    );

    if (session && supabase) {
      await supabase
        .from('inventory')
        .update({ published: newPublished })
        .eq('id', id)
        .eq('user_id', session.user.id);
    }
  };

  const deleteInventoryItem = async (id: string) => {
    const ok = await confirm({
      title: 'Remove Item',
      message: 'Are you sure you want to remove this item from your inventory?',
      confirmLabel: 'Remove',
      cancelLabel: 'Keep it',
      dangerous: true,
    });
    if (ok) {
      setInventory(prev => prev.filter(item => item.id !== id));
      toast('Item removed from inventory.', 'info');

      if (session && supabase) {
        try {
          await supabase.from('inventory').delete().eq('id', id).eq('user_id', session.user.id);
        } catch (err) {
          console.error('Failed to delete item from cloud', err);
        }
      }
    }
  };

  const bulkDeleteInventoryItems = async (ids: string[]) => {
    const ok = await confirm({
      title: `Remove ${ids.length} Items`,
      message: `Are you sure you want to remove ${ids.length} items from your inventory?`,
      confirmLabel: 'Remove All',
      cancelLabel: 'Keep Them',
      dangerous: true,
    });
    if (ok) {
      setInventory(prev => prev.filter(item => !ids.includes(item.id)));
      toast(`${ids.length} items removed.`, 'info');

      if (session && supabase) {
        try {
          await supabase.from('inventory').delete().in('id', ids).eq('user_id', session.user.id);
        } catch (err) {
          console.error('Failed to bulk delete from cloud', err);
        }
      }
    }
  };

  const bulkTogglePublished = async (ids: string[], publish: boolean) => {
    setInventory(prev =>
      prev.map(item =>
        ids.includes(item.id) ? { ...item, published: publish } : item
      )
    );
    toast(`${ids.length} items marked as ${publish ? 'published' : 'unpublished'}.`, 'success');

    if (session && supabase) {
      try {
        await supabase
          .from('inventory')
          .update({ published: publish })
          .in('id', ids)
          .eq('user_id', session.user.id);
      } catch (err) {
        console.error('Failed to bulk update cloud', err);
      }
    }
  };

  const extensionStatusLabel = {
    connected: '🧩 Extension Active',
    detecting: 'Detecting...',
    failed: '⚠ Install Extension',
  }[extensionStatus];

  return (
    <div className="app-container animate-fade-in">
      <nav className="app-nav">
        <div className="app-nav-brand">
          <h1 className="title app-logo" onClick={() => setAppState('inventory')}>
            VintedAI Lister
          </h1>
          <button
            className={`extension-badge extension-badge--${extensionStatus}`}
            title={
              extensionStatus === 'connected'
                ? 'Extension connected'
                : extensionStatus === 'detecting'
                ? 'Detecting extension...'
                : 'Extension not found — click to install'
            }
            onClick={() => extensionStatus !== 'connected' && setIsInstallModalOpen(true)}
          >
            <span className={`extension-dot${extensionStatus === 'detecting' ? ' extension-dot--pulse' : ''}`} />
            {extensionStatusLabel}
          </button>
        </div>

        <div className="app-nav-actions">
          {isSupabaseConfigured() && (
            <button
              className="btn-text"
              onClick={() => session && supabase ? supabase.auth.signOut() : setIsAuthOpen(true)}
              style={{ marginRight: '1rem' }}
            >
              {session ? 'Sign Out' : 'Sign In'}
            </button>
          )}
          <button
            className={`btn-secondary${appState === 'orders' ? ' nav-btn--active' : ''}`}
            onClick={() => setAppState('orders')}
          >
            Orders
          </button>
          <button
            className={`btn-secondary${appState === 'inventory' ? ' nav-btn--active' : ''}`}
            onClick={() => setAppState('inventory')}
          >
            Inventory ({inventory.length})
          </button>
          <button
            className={`btn-secondary${appState === 'upload' ? ' nav-btn--active' : ''}`}
            onClick={() => {
              setImagePreviewUrls([]);
              setAiResponse(null);
              setAppState('upload');
            }}
          >
            + New Listing
          </button>
        </div>
      </nav>

      <main className="app-main">
        {appState === 'upload' && (
          <div className="upload-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', maxWidth: '800px', margin: '0 auto' }}>
            <div className="glass-panel upload-panel">
              <DragDropZone onImagesSelected={handleImagesSelected} />
            </div>

            {uploadQueue.length > 0 && (
              <div className="upload-queue-container glass-panel animate-fade-in" style={{ padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 className="title">Queue: {uploadQueue.length} {uploadQueue.length === 1 ? 'Item' : 'Items'} Ready</h3>
                  <button className="btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.875rem' }} onClick={() => setUploadQueue([])}>
                    Clear All
                  </button>
                </div>
                
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                  {uploadQueue.map((urls, idx) => (
                    <div key={idx} style={{ position: 'relative', width: 80, height: 80, borderRadius: 8, overflow: 'hidden', border: '2px solid var(--glass-border)' }}>
                      <img src={urls[0]} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="Queue Item" />
                      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: 'bold' }}>
                         {urls.length} pics
                      </div>
                      <button 
                         onClick={() => setUploadQueue(q => q.filter((_, i) => i !== idx))}
                         style={{ position: 'absolute', top: 4, right: 4, background: 'var(--error, #ef4444)', color: 'white', border: 'none', borderRadius: '50%', width: 20, height: 20, cursor: 'pointer', lineHeight: '20px', textAlign: 'center', padding: 0, fontSize: '14px' }}
                      >×</button>
                    </div>
                  ))}
                </div>
                
                <button className="btn-primary" style={{ width: '100%' }} onClick={processUploadQueue}>
                   Generate {uploadQueue.length === 1 ? 'Listing' : `All ${uploadQueue.length} Listings`}
                </button>
              </div>
            )}
          </div>
        )}

        {appState === 'processing' && (
          <Loader error={aiError} onRetry={retryUpload} batchInfo={batchInfo || undefined} />
        )}

        {appState === 'dashboard' && aiResponse && imagePreviewUrls.length > 0 && (
          <ListingDashboard
            originalImages={imagePreviewUrls}
            data={aiResponse}
            photoroomApiKey={appSettings.photoroomApiKey}
            onReset={resetFlow}
            onRegenerate={handleRegenerate}
          />
        )}

        {appState === 'inventory' && (
          <InventoryView
            items={inventory}
            onDelete={deleteInventoryItem}
            onNewListing={() => setAppState('upload')}
            onViewListing={viewInventoryItem}
            onTogglePublished={togglePublished}
            onBulkDelete={bulkDeleteInventoryItems}
            onBulkPublish={bulkTogglePublished}
          />
        )}

        {appState === 'orders' && (
          <OrdersDashboard 
            orders={orders}
            isFetching={isFetchingOrders}
            onFetchOrders={fetchOrders}
            extensionStatus={extensionStatus}
            onRequestInstall={() => setIsInstallModalOpen(true)}
          />
        )}
      </main>

      <button
        className="settings-btn-floating title"
        onClick={() => setIsSettingsOpen(true)}
        title="Settings"
      >
        ⚙️
      </button>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSave={(settings) => {
          setAppSettings(settings);
          toast('Settings saved!', 'success');
        }}
        initialSettings={appSettings}
      />

      <ExtensionInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />

      <AuthModal 
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={() => {
          toast('Successfully signed in!', 'success');
        }}
      />
    </div>
  );
}

export default App;
