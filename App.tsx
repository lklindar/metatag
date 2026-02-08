
import React, { useState, useRef, useCallback } from 'react';
import { 
  Image as ImageIcon, 
  Video as VideoIcon, 
  Layout as LayoutIcon, 
  Upload, 
  Loader2, 
  CheckCircle2, 
  Copy, 
  Trash2,
  RefreshCw,
  Sparkles,
  Download,
  AlertCircle,
  X,
  FileText
} from 'lucide-react';
import { generateMetadata } from './services/geminiService';
import { AssetFile, MetadataResult, AssetType } from './types';

const CONCURRENCY_LIMIT = 5; // Process 5 assets at a time

const App: React.FC = () => {
  const [assets, setAssets] = useState<AssetFile[]>([]);
  const [activeTab, setActiveTab] = useState<AssetType>('image');
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helper to extract a frame from a video
  const extractVideoFrame = (videoUrl: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.src = videoUrl;
      video.crossOrigin = 'anonymous';
      video.currentTime = 1; // Extract frame at 1 second
      video.onloadeddata = () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      video.onerror = reject;
    });
  };

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files) return;

    const newAssets: AssetFile[] = Array.from(files).map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      preview: URL.createObjectURL(file), // Use ObjectURL for UI performance
      type: activeTab,
      status: 'pending'
    }));

    setAssets(prev => [...prev, ...newAssets]);
  }, [activeTab]);

  const removeAsset = (id: string) => {
    const assetToRemove = assets.find(a => a.id === id);
    if (assetToRemove) URL.revokeObjectURL(assetToRemove.preview);
    setAssets(prev => prev.filter(a => a.id !== id));
    if (selectedAssetId === id) setSelectedAssetId(null);
  };

  const processAsset = async (asset: AssetFile) => {
    if (asset.status === 'done' || asset.status === 'processing') return;
    
    setAssets(prev => prev.map(a => a.id === asset.id ? { ...a, status: 'processing' } : a));
    
    try {
      let analysisSource = asset.preview;
      
      // For video, extract a single frame for the Gemini API
      if (asset.type === 'video') {
        analysisSource = await extractVideoFrame(asset.preview);
      } else if (asset.type === 'image' || asset.type === 'vector') {
        // For images/vectors we need a base64 version for the API
        const reader = new FileReader();
        analysisSource = await new Promise((resolve) => {
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.readAsDataURL(asset.file);
        });
      }

      const result = await generateMetadata(analysisSource, asset.type);
      setAssets(prev => prev.map(a => a.id === asset.id ? { 
        ...a, 
        status: 'done', 
        metadata: result 
      } : a));
    } catch (err: any) {
      console.error(err);
      setAssets(prev => prev.map(a => a.id === asset.id ? { 
        ...a, 
        status: 'error', 
        error: "Failed to generate metadata" 
      } : a));
    }
  };

  const processAll = async () => {
    setIsProcessingAll(true);
    const pending = assets.filter(a => a.status === 'pending' || a.status === 'error');
    
    // Process in chunks of CONCURRENCY_LIMIT
    for (let i = 0; i < pending.length; i += CONCURRENCY_LIMIT) {
      const chunk = pending.slice(i, i + CONCURRENCY_LIMIT);
      await Promise.all(chunk.map(asset => processAsset(asset)));
    }
    
    setIsProcessingAll(false);
  };

  const downloadCSV = () => {
    const readyAssets = assets.filter(a => a.status === 'done' && a.metadata);
    if (readyAssets.length === 0) return;

    // Create CSV content
    let csvContent = "filename,title,description,keywords\n";
    readyAssets.forEach(asset => {
      const { title, description, keywords } = asset.metadata!;
      const cleanFilename = asset.file.name.replace(/,/g, '');
      const escapedTitle = title.replace(/"/g, '""');
      const escapedDesc = description.replace(/"/g, '""');
      const escapedKeywords = keywords.replace(/"/g, '""');
      csvContent += `"${cleanFilename}","${escapedTitle}","${escapedDesc}","${escapedKeywords}"\n`;
    });

    // Create blob and download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `metadata_upload_${activeTab}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const selectedAsset = assets.find(a => a.id === selectedAssetId);

  return (
    <div className="min-h-screen pb-12">
      {/* Header */}
      <header className="sticky top-0 z-50 glass-panel border-b border-slate-700/50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2 rounded-xl shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                StockMaster AI
              </h1>
              <p className="text-[10px] text-indigo-400 font-bold tracking-tighter uppercase">Bulk Metadata Engine</p>
            </div>
          </div>

          <div className="flex bg-slate-800/50 p-1 rounded-xl border border-slate-700/50">
            {(['image', 'vector', 'video'] as AssetType[]).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  assets.forEach(a => URL.revokeObjectURL(a.preview));
                  setActiveTab(tab);
                  setAssets([]);
                  setSelectedAssetId(null);
                }}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                  activeTab === tab 
                  ? 'bg-indigo-600 text-white shadow-lg' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                }`}
              >
                {tab === 'image' && <ImageIcon className="w-4 h-4" />}
                {tab === 'vector' && <LayoutIcon className="w-4 h-4" />}
                {tab === 'video' && <VideoIcon className="w-4 h-4" />}
                <span className="capitalize">{tab}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Asset Queue */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-panel rounded-2xl overflow-hidden shadow-xl border border-slate-700/50">
            <div className="p-6 border-b border-slate-700/50 flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-400" />
                Upload Queue
              </h2>
              <span className="text-xs bg-slate-800 px-2 py-1 rounded text-slate-400 font-mono">
                {assets.length} items
              </span>
            </div>

            <div className="p-6">
              {assets.length === 0 ? (
                <div 
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-700/50 rounded-2xl p-12 flex flex-col items-center justify-center cursor-pointer hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all group"
                >
                  <div className="bg-slate-800 p-4 rounded-full mb-4 group-hover:scale-110 transition-transform">
                    <Upload className="w-8 h-8 text-slate-500 group-hover:text-indigo-400" />
                  </div>
                  <p className="text-slate-300 font-medium text-center">Bulk Upload {activeTab}s</p>
                  <p className="text-slate-500 text-xs mt-1 text-center">
                    Drag and drop up to 50 files<br/>
                    Fast concurrent AI processing
                  </p>
                  <input 
                    type="file" 
                    multiple 
                    className="hidden" 
                    ref={fileInputRef} 
                    onChange={(e) => handleFiles(e.target.files)}
                    accept={activeTab === 'image' ? "image/*" : activeTab === 'video' ? "video/*" : ".svg,.eps,.ai"}
                  />
                </div>
              ) : (
                <div className="space-y-3 max-h-[500px] overflow-y-auto scrollbar-hide pr-1">
                  {assets.map((asset) => (
                    <div 
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className={`group p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-4 ${
                        selectedAssetId === asset.id 
                        ? 'bg-indigo-500/10 border-indigo-500/50 shadow-lg shadow-indigo-500/5' 
                        : 'bg-slate-800/30 border-slate-700/50 hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="w-16 h-12 rounded-lg bg-black overflow-hidden flex-shrink-0 border border-slate-700 relative">
                        {asset.type === 'video' ? (
                          <video src={asset.preview} className="w-full h-full object-cover opacity-60" />
                        ) : (
                          <img src={asset.preview} className="w-full h-full object-cover" alt="prev" />
                        )}
                        <div className="absolute inset-0 flex items-center justify-center">
                          {asset.status === 'processing' && <Loader2 className="w-4 h-4 text-white animate-spin" />}
                          {asset.status === 'done' && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                          {asset.status === 'error' && <AlertCircle className="w-4 h-4 text-red-400" />}
                        </div>
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-200 truncate">{asset.file.name}</p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-tighter">
                          {(asset.file.size / 1024 / 1024).toFixed(2)} MB • {asset.status}
                        </p>
                      </div>

                      <button 
                        onClick={(e) => { e.stopPropagation(); removeAsset(asset.id); }}
                        className="p-2 text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full p-3 rounded-xl border border-dashed border-slate-700 text-slate-500 hover:text-indigo-400 hover:border-indigo-500/50 text-xs font-bold transition-colors"
                  >
                    + ADD MORE FILES
                  </button>
                </div>
              )}
            </div>

            {assets.length > 0 && (
              <div className="p-6 bg-slate-900/50 border-t border-slate-700/50 flex flex-col gap-3">
                <div className="flex gap-3">
                  <button
                    onClick={processAll}
                    disabled={isProcessingAll || assets.every(a => a.status === 'done')}
                    className="flex-1 py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-600 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    {isProcessingAll ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Generate Metadata ({assets.filter(a => a.status === 'pending').length})
                      </>
                    )}
                  </button>
                  <button
                    onClick={downloadCSV}
                    disabled={!assets.some(a => a.status === 'done')}
                    className="px-6 bg-green-600 hover:bg-green-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                    title="Download CSV for Bulk Upload"
                  >
                    <Download className="w-5 h-5" />
                    <span className="text-xs">CSV</span>
                  </button>
                </div>
                {isProcessingAll && (
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-full transition-all duration-500"
                      style={{ width: `${(assets.filter(a => a.status === 'done').length / assets.length) * 100}%` }}
                    ></div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Details & Results */}
        <div className="lg:col-span-7">
          <div className="glass-panel rounded-2xl shadow-xl h-full flex flex-col min-h-[600px] border border-slate-700/50">
            {selectedAsset ? (
              <div className="flex flex-col h-full">
                <div className="p-6 border-b border-slate-700/50 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold text-slate-200">Asset Insight</h2>
                    <p className="text-[10px] text-slate-500 truncate max-w-[250px]">{selectedAsset.file.name}</p>
                  </div>
                  
                  {selectedAsset.status === 'done' ? (
                    <div className="flex items-center gap-2 px-3 py-1 bg-green-500/10 text-green-400 rounded-full border border-green-500/20 text-xs font-bold uppercase tracking-widest">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                    </div>
                  ) : selectedAsset.status === 'processing' ? (
                    <div className="flex items-center gap-2 px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-full border border-indigo-500/20 text-xs font-bold uppercase tracking-widest animate-pulse">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyzing
                    </div>
                  ) : (
                    <button 
                      onClick={() => processAsset(selectedAsset)}
                      className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold uppercase tracking-widest border border-slate-700 transition-all active:scale-[0.95]"
                    >
                      Process Item
                    </button>
                  )}
                </div>

                <div className="p-6 space-y-8 flex-1 overflow-y-auto">
                  {/* Asset View */}
                  <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-700 flex items-center justify-center shadow-inner group">
                    {selectedAsset.type === 'video' ? (
                      <video src={selectedAsset.preview} className="max-h-full" controls />
                    ) : (
                      <img src={selectedAsset.preview} className="max-h-full object-contain" alt="Selected Preview" />
                    )}
                    <div className="absolute top-4 left-4">
                       <span className="px-2 py-1 rounded bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-bold text-white uppercase tracking-widest">
                         {selectedAsset.type}
                       </span>
                    </div>
                  </div>

                  {selectedAsset.status === 'done' && selectedAsset.metadata ? (
                    <div className="space-y-6">
                      {/* Title */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">Title</label>
                          <button 
                            onClick={() => copyToClipboard(selectedAsset.metadata!.title, 'title')}
                            className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors uppercase flex items-center gap-1"
                          >
                            {copiedId === 'title' ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedId === 'title' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-700/50 text-slate-200 font-medium leading-relaxed">
                          {selectedAsset.metadata.title}
                        </div>
                      </div>

                      {/* Description */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">Description</label>
                          <button 
                            onClick={() => copyToClipboard(selectedAsset.metadata!.description, 'desc')}
                            className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors uppercase flex items-center gap-1"
                          >
                            {copiedId === 'desc' ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedId === 'desc' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-700/50 text-slate-300 text-sm leading-relaxed">
                          {selectedAsset.metadata.description}
                        </div>
                      </div>

                      {/* Keywords */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">Keywords (49)</label>
                          <button 
                            onClick={() => copyToClipboard(selectedAsset.metadata!.keywords, 'keys')}
                            className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 transition-colors uppercase flex items-center gap-1"
                          >
                            {copiedId === 'keys' ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedId === 'keys' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-700/50 text-slate-400 text-xs leading-relaxed italic">
                          {selectedAsset.metadata.keywords}
                        </div>
                      </div>
                    </div>
                  ) : selectedAsset.status === 'processing' ? (
                    <div className="py-20 flex flex-col items-center justify-center space-y-4">
                      <Loader2 className="w-12 h-12 text-indigo-500 animate-spin" />
                      <p className="text-slate-400 text-sm font-bold uppercase tracking-widest">Generating Metadata</p>
                    </div>
                  ) : (
                    <div className="py-20 flex flex-col items-center justify-center text-slate-600">
                      <Sparkles className="w-12 h-12 mb-4 opacity-10" />
                      <p className="text-sm font-bold uppercase tracking-widest">Metadata Empty</p>
                      <button 
                        onClick={() => processAsset(selectedAsset)}
                        className="mt-6 px-8 py-3 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 rounded-xl font-bold transition-all border border-indigo-500/20"
                      >
                        Start Analysis
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-600 p-12 text-center">
                <div className="w-24 h-24 rounded-full bg-slate-900/50 border border-slate-800 flex items-center justify-center mb-6">
                  <ImageIcon className="w-10 h-10 opacity-20" />
                </div>
                <h3 className="text-slate-300 font-bold text-lg mb-2">Editor Panel</h3>
                <p className="max-w-xs text-slate-500 text-sm leading-relaxed">
                  Select an asset from the queue to review or regenerate its metadata. Use Download CSV to get a sidecar file for bulk uploading.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-7xl mx-auto px-4 mt-12 pt-8 border-t border-slate-800/50">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
           <div className="flex items-center gap-2">
             <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></div>
             <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Concurrent Processing Active (x{CONCURRENCY_LIMIT})</p>
           </div>
           <p className="text-slate-600 text-[10px] font-medium">
             StockMaster AI • Fast Metadata Engine • Contributors Edition
           </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
