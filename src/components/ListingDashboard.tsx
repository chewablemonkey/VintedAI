import React, { useState } from 'react';
import type { EnhancementResponse, VintedListing } from '../services/aiService';
import { applyStudioEffects, type StudioSettings } from '../utils/imageProcessor';
import { useToast } from './Toast';
import './ListingDashboard.css';

interface ListingDashboardProps {
  originalImages: string[];
  data: EnhancementResponse;
  photoroomApiKey?: string;
  onReset: (savedData: VintedListing | null, images: string[]) => void;
  onRegenerate?: () => void;
}

const VINTED_CONDITIONS = [
  'New with tags',
  'New without tags',
  'Very good',
  'Good',
  'Satisfactory',
] as const;

// A subset of Vinted's most common category paths for the autocomplete
const VINTED_CATEGORIES = [
  'Men / Clothes / Tops & t-shirts',
  'Men / Clothes / Jumpers & sweaters',
  'Men / Clothes / Coats & jackets',
  'Men / Clothes / Jeans',
  'Men / Clothes / Trousers',
  'Men / Shoes / Trainers',
  'Men / Shoes / Boots',
  'Women / Clothes / Tops & t-shirts',
  'Women / Clothes / Dresses',
  'Women / Clothes / Jumpers & sweaters',
  'Women / Clothes / Coats & jackets',
  'Women / Clothes / Jeans',
  'Women / Shoes / Trainers',
  'Women / Shoes / Boots',
  'Women / Bags / Handbags',
  'Kids / Boys clothing / Tops',
  'Kids / Girls clothing / Tops',
  'Kids / Shoes / Trainers',
  'Home / Textiles / Cushions',
];

const PRESET_BACKGROUND_COLORS = [
  { name: 'White', hex: '#ffffff' },
  { name: 'Off-White', hex: '#f9f9f9' },
  { name: 'Light Grey', hex: '#e5e7eb' },
  { name: 'Pastel Blue', hex: '#e0f2fe' },
  { name: 'Pastel Pink', hex: '#fce7f3' },
];

export const ListingDashboard: React.FC<ListingDashboardProps> = ({ originalImages, data, photoroomApiKey, onReset, onRegenerate }) => {
  const { toast } = useToast();
  const [formData, setFormData] = useState(data.listingDetails);
  const [showOriginal, setShowOriginal] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  // Category Autocomplete State
  const [showCategorySuggestions, setShowCategorySuggestions] = useState(false);

  // Advanced Studio State
  const [processedImages, setProcessedImages] = useState<string[] | null>(null);
  const [isProcessingStudio, setIsProcessingStudio] = useState(false);
  const [sliderPosition, setSliderPosition] = useState(50); // 0-100% for Before/After slider
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  
  const savedSettings = JSON.parse(localStorage.getItem('APP_SETTINGS') || '{}');
  const [studioSettings, setStudioSettings] = useState<StudioSettings>({
    backgroundColor: '#ffffff',
    enhanceLighting: true,
    addShadows: true,
    removeBackground: true,
    photoroomApiKey: photoroomApiKey || savedSettings.photoroomApiKey || '',
  });

  const [platforms, setPlatforms] = useState({
    vinted: true,
    depop: false,
    ebay: false,
    shopify: false
  });

  const currentImages = showOriginal ? originalImages : (processedImages || originalImages);

  const copyToClipboard = (label: string, value: string) => {
    navigator.clipboard.writeText(value).then(() => {
      toast(`${label} copied to clipboard!`, 'success');
    }).catch(() => toast('Copy failed — please copy manually.', 'error'));
  };

  const handleDownload = () => {
    const dataUrl = currentImages[selectedImageIndex];
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `vinted-ai-image-${selectedImageIndex + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast('Image downloaded!', 'success');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handlePlatformToggle = (platform: keyof typeof platforms) => {
    setPlatforms(prev => ({ ...prev, [platform]: !prev[platform] }));
  };

  const handleApplyStudio = async () => {
    setIsProcessingStudio(true);
    try {
      const results = await Promise.all(
        originalImages.map(async (img) => {
          const res = await applyStudioEffects(img, studioSettings);
          return res;
        })
      );
      setProcessedImages(results);
      setShowOriginal(false);
    } catch (err) {
      console.error("[ListingDashboard] Studio processing failed:", err);
      alert("Failed to apply studio effects. The image might be tainted or invalid.");
    } finally {
      setIsProcessingStudio(false);
    }
  };

  const handlePublish = () => {
    const selectedPlatforms = Object.entries(platforms)
      .filter(([, isSelected]) => isSelected)
      .map(([name]) => name.charAt(0).toUpperCase() + name.slice(1));
      
    if (selectedPlatforms.length === 0) {
      alert('Please select at least one platform to publish to.');
      return;
    }

    // If Vinted is selected, trigger the Chrome Extension bridge
    if (platforms.vinted) {
      const payload = {
        ...formData,
        // Detect regional Vinted domain from browser language
        vintedDomain: navigator.language.startsWith('fr')
          ? 'https://www.vinted.fr'
          : navigator.language.startsWith('de')
          ? 'https://www.vinted.de'
          : 'https://www.vinted.co.uk',
      };

      // Fire the postMessage — the Chrome Extension bridge.js picks this up
      window.postMessage({ type: 'VINTED_AI_PUBLISH', payload }, '*');
      console.log('[Vinted AI Lister] Sent VINTED_AI_PUBLISH to extension.');
    }

    // Simulate Depop, eBay, Shopify (could be real API calls in future)
    const otherPlatforms = selectedPlatforms.filter(p => p !== 'Vinted');
    if (otherPlatforms.length > 0) {
      console.log('[Vinted AI Lister] Would publish to:', otherPlatforms.join(', '));
    }

    // Pass the saved item data and the BEST images to parent (processed if available, else original)
    onReset(formData, processedImages || originalImages);
  };

  const handleSliderMove = (e: React.MouseEvent | React.TouchEvent | MouseEvent | TouchEvent) => {
    if (!isDraggingSlider || !processedImages) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect?.() || 
                 (e.target as HTMLElement).closest('.image-wrapper')?.getBoundingClientRect();
    if (!rect) return;
    
    let clientX = 0;
    if ('touches' in e) clientX = e.touches[0].clientX;
    else if ('clientX' in e) clientX = (e as React.MouseEvent).clientX;

    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPosition((x / rect.width) * 100);
  };
  
  return (
    <div className="dashboard-container animate-fade-in">
      {/* Left panel: Image comparison */}
      <div className="image-comparison-panel glass-panel" style={{ padding: '1rem' }}>
        <div 
          className="image-wrapper"
          onMouseMove={isDraggingSlider ? handleSliderMove : undefined}
          onTouchMove={isDraggingSlider ? handleSliderMove : undefined}
          onMouseUp={() => setIsDraggingSlider(false)}
          onMouseLeave={() => setIsDraggingSlider(false)}
          onTouchEnd={() => setIsDraggingSlider(false)}
        >
          {/* Always show original as base */}
          {!processedImages && <span className="badge-enhanced">Original</span>}
          
          <img 
            src={originalImages[selectedImageIndex]} 
            alt="Original product" 
            className="preview-image"
            style={{ 
               position: processedImages ? 'absolute' : 'relative',
               width: '100%', height: '100%', objectFit: 'cover'
            }}
          />

          {/* Show processed image mapped over top with clip-path via slider */}
          {processedImages && (
            <>
              <span className="badge-enhanced" style={{ background: 'var(--success)' }}>Studio Polish Applied</span>
              <img 
                src={processedImages[selectedImageIndex]} 
                alt="Processed product" 
                className="preview-image"
                style={{ 
                  position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover',
                  clipPath: `inset(0 0 0 ${sliderPosition}%)` 
                }}
              />
              
              {/* Slider Handle */}
              <div 
                className="before-after-slider"
                style={{ left: `${sliderPosition}%` }}
                onMouseDown={() => setIsDraggingSlider(true)}
                onTouchStart={() => setIsDraggingSlider(true)}
              >
                <div className="slider-line"></div>
                <div className="slider-button">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M8 17L3 12M3 12L8 7M3 12H21M16 17L21 12M21 12L16 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </div>
              </div>
              
              <span className="original-label" style={{ right: '1rem', left: 'auto' }}>After</span>
              <span className="original-label">Before</span>
            </>
          )}

          <button 
            type="button" 
            className="download-image-btn"
            onClick={handleDownload}
            title="Download this image"
          >
            ⬇️ Download
          </button>
        </div>
        
        {currentImages.length > 1 && (
          <div className="thumbnail-gallery">
            {currentImages.map((img, idx) => (
              <img 
                key={idx}
                src={img}
                alt={`Thumbnail ${idx + 1}`}
                className={`thumbnail ${selectedImageIndex === idx ? 'active' : ''}`}
                onClick={() => setSelectedImageIndex(idx)}
              />
            ))}
          </div>
        )}

        {/* Advanced Studio Tools Panel */}
        <div className="studio-tools-panel" style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-subtle)' }}>
          <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', color: 'var(--accent-secondary)' }}>✨ Studio Image Polish</h3>
          
          <div className="studio-controls" style={{ display: 'grid', gap: '1rem' }}>
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={studioSettings.removeBackground}
                onChange={(e) => setStudioSettings(prev => ({ ...prev, removeBackground: e.target.checked }))}
              />
              Auto-Remove Background
            </label>

            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={studioSettings.enhanceLighting}
                onChange={(e) => setStudioSettings(prev => ({ ...prev, enhanceLighting: e.target.checked }))}
              />
              Enhance Lighting & Contrast
            </label>

            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={studioSettings.addShadows}
                onChange={(e) => setStudioSettings(prev => ({ ...prev, addShadows: e.target.checked }))}
              />
              Add Drop Shadow
            </label>

            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Studio Background</label>
              
              <div className="color-swatches" style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                {PRESET_BACKGROUND_COLORS.map(color => (
                  <button
                    key={color.hex}
                    type="button"
                    className={`color-swatch ${studioSettings.backgroundColor === color.hex ? 'active' : ''}`}
                    style={{ background: color.hex }}
                    onClick={() => setStudioSettings(prev => ({ ...prev, backgroundColor: color.hex }))}
                    title={color.name}
                  />
                ))}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input 
                  type="color" 
                  value={studioSettings.backgroundColor}
                  onChange={(e) => setStudioSettings(prev => ({ ...prev, backgroundColor: e.target.value }))}
                  style={{ width: '40px', height: '40px', padding: 0, border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                />
                <span style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{studioSettings.backgroundColor}</span>
              </div>
            </div>

            <button 
              type="button" 
              className={`btn-primary ${isProcessingStudio ? 'processing-studio-btn' : ''}`}
              onClick={handleApplyStudio}
              disabled={isProcessingStudio}
              style={{ marginTop: '0.5rem', width: '100%', position: 'relative', overflow: 'hidden' }}
            >
              {isProcessingStudio ? (
                <>
                  <span style={{ position: 'relative', zIndex: 2 }}>Applying Polish... Hang tight ✨</span>
                  <div className="processing-bar-fill"></div>
                </>
              ) : 'Apply Studio Polish to Images'}
            </button>
          </div>
        </div>
      </div>

      {/* Right panel: AI Generated Form */}
      <div className="form-panel glass-panel">
        <div className="form-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2>Premium Listing Details</h2>
            <p className="subtitle" style={{ fontSize: '0.95rem' }}>AI generated optimal details for your item.</p>
          </div>
          {onRegenerate && (
            <button 
              type="button" 
              className="btn-secondary" 
              onClick={onRegenerate}
              title="Re-run AI generation with a different prompt variation"
              style={{ fontSize: '0.85rem', padding: '0.4rem 0.8rem' }}
            >
              ✨ Regenerate
            </button>
          )}
        </div>

        <form className="listing-form" onSubmit={(e) => e.preventDefault()}>
          <div className="input-group">
            <div className="input-label-row">
              <label className="input-label">Title</label>
              <span className={`char-count${formData.title.length > 60 ? ' char-count--over' : ''}`}>
                {formData.title.length}/60
              </span>
              <button type="button" className="copy-btn" onClick={() => copyToClipboard('Title', formData.title)}>📋</button>
            </div>
            <input 
              type="text" 
              name="title"
              className={`input-field${formData.title.length > 60 ? ' input-field--warn' : ''}`}
              value={formData.title}
              onChange={handleChange}
              maxLength={80}
            />
          </div>

          <div className="input-group">
            <div className="input-label-row">
              <label className="input-label">Description</label>
              <button type="button" className="copy-btn" onClick={() => copyToClipboard('Description', formData.description)}>📋</button>
            </div>
            <textarea 
              name="description"
              className="input-field" 
              value={formData.description}
              onChange={handleChange}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="input-group">
              <label className="input-label">Brand</label>
              <input 
                type="text" 
                name="brand"
                className="input-field" 
                value={formData.brand}
                onChange={handleChange}
              />
            </div>
            
            <div className="input-group">
              <label className="input-label">Condition</label>
              <select
                name="condition"
                className="input-field"
                value={VINTED_CONDITIONS.includes(formData.condition as typeof VINTED_CONDITIONS[number]) ? formData.condition : ''}
                onChange={handleChange}
              >
                <option value="" disabled>Select condition...</option>
                {VINTED_CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="input-group">
              <label className="input-label">Color</label>
              <input 
                type="text" 
                name="color"
                className="input-field" 
                value={formData.color}
                onChange={handleChange}
              />
            </div>
            
            <div className="input-group">
              <label className="input-label">Size</label>
              <input 
                type="text" 
                name="size"
                className="input-field" 
                value={formData.size}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">Defects / Stains</label>
            <textarea 
              name="defects"
              className="input-field" 
              value={formData.defects}
              onChange={handleChange}
              style={{ minHeight: '60px' }}
            />
          </div>

          <div className="input-group">
            <label className="input-label">Est. Date of Manufacture</label>
            <input 
              type="text" 
              name="estimatedDateOfManufacture"
              className="input-field" 
              value={formData.estimatedDateOfManufacture}
              onChange={handleChange}
            />
          </div>

          <div className="input-group" style={{ position: 'relative' }}>
            <label className="input-label">Category</label>
            <input 
              type="text" 
              name="category"
              className="input-field" 
              value={formData.category}
              onChange={(e) => {
                handleChange(e);
                setShowCategorySuggestions(true);
              }}
              onFocus={() => setShowCategorySuggestions(true)}
              onBlur={() => setTimeout(() => setShowCategorySuggestions(false), 200)}
              autoComplete="off"
            />
            {showCategorySuggestions && formData.category.length > 0 && (
              <ul className="autocomplete-dropdown">
                {VINTED_CATEGORIES.filter(c => c.toLowerCase().includes(formData.category.toLowerCase())).slice(0, 6).map(cat => (
                  <li 
                    key={cat} 
                    onClick={() => {
                      setFormData(prev => ({ ...prev, category: cat }));
                      setShowCategorySuggestions(false);
                    }}
                  >
                    {cat}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="input-group" style={{ marginBottom: '1.5rem' }}>
            <div className="input-label-row">
              <label className="input-label">Suggested Price</label>
              <button type="button" className="copy-btn" onClick={() => copyToClipboard('Price', formData.suggestedPrice)}>📋</button>
            </div>
            <div className="price-input-wrapper">
              <input 
                type="text" 
                name="suggestedPrice"
                className="input-field" 
                value={formData.suggestedPrice}
                onChange={handleChange}
                style={{ fontFamily: 'monospace' }}
              />
            </div>
          </div>

          <div className="cross-publish-section">
            <label className="input-label">Publish to Marketplaces</label>
            <div className="platform-toggles">
              {Object.entries(platforms).map(([key, isSelected]) => (
                <label key={key} className={`platform-toggle ${isSelected ? 'selected' : ''}`}>
                  <input 
                    type="checkbox" 
                    checked={isSelected}
                    onChange={() => handlePlatformToggle(key as keyof typeof platforms)}
                    style={{ display: 'none' }}
                  />
                  <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
                </label>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: 'auto' }}>
            <button type="button" className="btn-primary" style={{ flex: 1, background: 'var(--bg-surface)' }} onClick={() => onReset(null, [])}>
              Cancel Setup
            </button>
            <button type="button" className="btn-primary" style={{ flex: 2 }} onClick={handlePublish}>
              Publish Listing
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
