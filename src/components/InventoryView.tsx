import React, { useState, useMemo } from 'react';
import type { VintedListing } from '../services/aiService';
import './InventoryView.css';

export interface InventoryItem {
  id: string;
  dateAdded: number;
  images: string[];
  listingData: VintedListing;
  published?: boolean;
}

interface InventoryViewProps {
  items: InventoryItem[];
  onDelete: (id: string) => void;
  onNewListing: () => void;
  onViewListing?: (item: InventoryItem) => void;
  onTogglePublished?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onBulkPublish?: (ids: string[], publish: boolean) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  items,
  onDelete,
  onNewListing,
  onViewListing,
  onTogglePublished,
  onBulkDelete,
  onBulkPublish,
}) => {
  const [search, setSearch] = useState('');
  const [filterState, setFilterState] = useState<'all' | 'drafts' | 'published'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    let result = items;

    if (filterState === 'drafts') {
      result = result.filter(item => !item.published);
    } else if (filterState === 'published') {
      result = result.filter(item => item.published);
    }

    if (!q) return result;
    return result.filter(item =>
      item.listingData.title.toLowerCase().includes(q) ||
      item.listingData.brand.toLowerCase().includes(q) ||
      item.listingData.category.toLowerCase().includes(q)
    );
  }, [items, search, filterState]);

  return (
    <div className="inventory-container animate-fade-in">
      <div className="inventory-header">
        <h2>Your Inventory <span className="inventory-count">{items.length}</span></h2>
        <button className="btn-primary inventory-new-btn" onClick={onNewListing}>
          + New AI Listing
        </button>
      </div>

      {items.length > 0 && (
        <div className="inventory-search-row" style={{ display: 'flex', gap: '1rem' }}>
          <input
            type="search"
            className="input-field inventory-search"
            style={{ flex: 1 }}
            placeholder="🔍 Search by title, brand, or category..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            className="input-field"
            style={{ width: '200px' }}
            value={filterState}
            onChange={e => setFilterState(e.target.value as 'all' | 'drafts' | 'published')}
          >
            <option value="all">All Items</option>
            <option value="drafts">Drafts (Unpublished)</option>
            <option value="published">Published</option>
          </select>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="bulk-actions-toolbar glass-panel animate-fade-in" style={{ padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', border: '1px solid var(--primary-color)' }}>
          <div>
            <strong>{selectedIds.size}</strong> {selectedIds.size === 1 ? 'item' : 'items'} selected
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            {onBulkPublish && (
              <>
                <button className="btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.875rem' }} onClick={() => { onBulkPublish(Array.from(selectedIds), true); setSelectedIds(new Set()); }}>
                  Publish Selected
                </button>
                <button className="btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.875rem' }} onClick={() => { onBulkPublish(Array.from(selectedIds), false); setSelectedIds(new Set()); }}>
                  Unpublish Selected
                </button>
              </>
            )}
            {onBulkDelete && (
              <button className="btn-secondary inventory-delete-btn" style={{ padding: '0.4rem 0.8rem', fontSize: '0.875rem' }} onClick={() => { onBulkDelete(Array.from(selectedIds)); setSelectedIds(new Set()); }}>
                Delete Selected
              </button>
            )}
            <button className="btn-text" onClick={() => setSelectedIds(new Set())}>Cancel</button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty-inventory glass-panel">
          <div className="empty-inventory-icon">📦</div>
          <h3>No listings yet</h3>
          <p>Process your first batch of images to build your inventory.</p>
          <button className="btn-primary" style={{ marginTop: '1rem' }} onClick={onNewListing}>
            + Create First Listing
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-inventory glass-panel">
          <p>No items match "<strong>{search}</strong>"</p>
        </div>
      ) : (
        <div className="inventory-grid">
          {filtered.map(item => (
            <div key={item.id} className={`inventory-card glass-panel ${selectedIds.has(item.id) ? 'selected' : ''}`} style={{ position: 'relative' }}>
              <input 
                type="checkbox" 
                checked={selectedIds.has(item.id)}
                onChange={() => {
                  setSelectedIds(prev => {
                    const next = new Set(prev);
                    if (next.has(item.id)) next.delete(item.id);
                    else next.add(item.id);
                    return next;
                  });
                }}
                style={{ position: 'absolute', top: 12, left: 12, zIndex: 10, width: 18, height: 18, cursor: 'pointer' }}
              />
              <div className="inventory-image-wrapper" onClick={() => {
                setSelectedIds(prev => {
                  const next = new Set(prev);
                  if (next.has(item.id)) next.delete(item.id);
                  else next.add(item.id);
                  return next;
                });
              }} style={{ cursor: 'pointer' }}>
                {item.images[0] && (
                  <img src={item.images[0]} alt={item.listingData.title} className="inventory-image" />
                )}
                <span className="inventory-price-tag">{item.listingData.suggestedPrice}</span>
                {item.published && (
                  <span className="inventory-published-badge">✓ Published</span>
                )}
              </div>
              <div className="inventory-details">
                <h3 className="inventory-title">{item.listingData.title}</h3>
                <div className="inventory-meta">
                  <span className="inventory-brand">{item.listingData.brand}</span>
                  <span>{item.listingData.size}</span>
                  <span className="inventory-condition">{item.listingData.condition}</span>
                </div>
                <div className="inventory-actions">
                  {onViewListing && (
                    <button className="btn-secondary" onClick={() => onViewListing(item)}>
                      View Listing
                    </button>
                  )}
                  {onTogglePublished && (
                    <button
                      className="btn-secondary"
                      style={{ color: item.published ? 'var(--success)' : 'var(--text-muted)' }}
                      onClick={() => onTogglePublished(item.id)}
                      title={item.published ? 'Mark as unpublished' : 'Mark as published'}
                    >
                      {item.published ? '✓ Published' : 'Mark Published'}
                    </button>
                  )}
                  <button className="btn-secondary inventory-delete-btn" onClick={() => onDelete(item.id)}>
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
