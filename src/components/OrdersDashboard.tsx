import './OrdersDashboard.css';

export interface VintedOrder {
  id: string;
  title: string;
  buyer: string;
  price: string;
  status: string;
  imageUrl: string;
  labelUrl: string;
}

interface OrdersDashboardProps {
  orders: VintedOrder[];
  isFetching: boolean;
  onFetchOrders: () => void;
  extensionStatus: 'detecting' | 'connected' | 'failed';
  onRequestInstall: () => void;
}

export function OrdersDashboard({ orders, isFetching, onFetchOrders, extensionStatus, onRequestInstall }: OrdersDashboardProps) {
  const handlePrintLabel = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="orders-dashboard animate-fade-in">
      <div className="orders-header">
        <div>
          <h2 className="title">Pending Orders</h2>
          <p className="subtitle">Manage shipments and print Vinted labels directly.</p>
        </div>
        <button 
          className="btn-primary" 
          onClick={() => {
            if (extensionStatus !== 'connected') {
              onRequestInstall();
              return;
            }
            onFetchOrders();
          }}
          disabled={isFetching}
        >
          {isFetching ? (
            <>
              <span className="spinner"></span>
              Syncing...
            </>
          ) : (
            <>
              <span>🔄</span> Sync Orders
            </>
          )}
        </button>
      </div>

      <div className="orders-grid">
        {orders.length === 0 && !isFetching && (
          <div className="empty-state">
            <div className="empty-icon">📦</div>
            <h3>No Pending Orders</h3>
            <p>Sync with Vinted to pull in your latest sales.</p>
          </div>
        )}

        {orders.map((order) => (
          <div key={order.id} className="order-card glass-panel animate-fade-in">
            <div className="order-image-wrapper">
              <img src={order.imageUrl} alt={order.title} className="order-image" loading="lazy" />
            </div>
            <div className="order-details">
              <h3 className="order-title">{order.title}</h3>
              <div className="order-meta">
                <span className="order-buyer">👤 {order.buyer}</span>
                <span className="order-price">{order.price}</span>
              </div>
              <div className="order-status-badge">{order.status}</div>
            </div>
            <div className="order-actions">
              <button 
                className="btn-primary print-label-btn"
                onClick={() => handlePrintLabel(order.labelUrl)}
              >
                🖨️ Print Label
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
