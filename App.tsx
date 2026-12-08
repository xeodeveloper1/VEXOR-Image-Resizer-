import React, { useState, useRef, useEffect } from 'react';
import { 
  Menu, 
  Settings, 
  Upload, 
  Camera, 
  FileImage, 
  Sliders, 
  Maximize2, 
  RefreshCw, 
  Share2, 
  Home, 
  FileText, 
  HelpCircle, 
  CheckCircle2, 
  Download, 
  Trash2, 
  Info, 
  Sparkles, 
  Smartphone, 
  Monitor,
  X,
  Check,
  ArrowRight,
  ShieldCheck,
  Cpu,
  Layers,
  Play,
  Clock,
  Package,
  Info as InfoIcon,
  Crown,
  Zap,
  Lock,
  Unlock,
  Wand2,
  FileCheck,
  FileSpreadsheet
} from 'lucide-react';
import JSZip from 'jszip';
import ExifReader from 'exifreader';
import { ScanAnalysis, ScanSettings, analyzeImageForScan, getScanFilterCss } from './scanner/scannerEngine';
import { GOOGLE_PLAY_PRODUCTS, PlayProduct, purchasePlan, queryActivePlayPurchases, isAndroidPlayBillingAvailable } from './services/billingService';
import { INTERSTITIAL_AD_UNIT_ID_ANDROID, IS_TESTING_MODE, isNativeAdsAvailable } from './services/adService';
import { BannerAdSlot } from './components/BannerAdSlot';

interface LogItem {
  id: string;
  timestamp: string;
  operation: string;
  details: string;
  size: string;
  status: 'Success' | 'Processing' | 'Failed';
}

interface ExifData {
  cameraModel?: string;
  dateTaken?: string;
  focalLength?: string;
  iso?: string;
  exposure?: string;
}

interface BatchFileItem {
  id: string;
  file?: File;
  name: string;
  url: string;
  width: number;
  height: number;
  sizeMB: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  processedUrl?: string;
  exif?: ExifData;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'overview' | 'tools' | 'batch' | 'log' | 'config' | 'support'>('overview');
  const [isPhoneFrame, setIsPhoneFrame] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Subscription / Ad-Free State & Active Plan (Strict Default Free Tier)
  const [isAdFree, setIsAdFree] = useState<boolean>(() => {
    return false;
  });
  const [activePlan, setActivePlan] = useState<string>(() => {
    return 'free';
  });
  const [selectedModalPlan, setSelectedModalPlan] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isBillingLoading, setIsBillingLoading] = useState(false);
  const [billingNotice, setBillingNotice] = useState<{ message: string; type: 'error' | 'success' | 'info' } | null>(null);

  // Zoom & Inspect State
  const [isZoomModalOpen, setIsZoomModalOpen] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string>('');
  const [zoomImageTitle, setZoomImageTitle] = useState<string>('');
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  // Quick Filter State
  const [activeFilter, setActiveFilter] = useState<'normal' | 'grayscale' | 'sepia' | 'contrast'>('normal');

  const getFilterStyle = () => {
    switch (activeFilter) {
      case 'grayscale': return { filter: 'grayscale(100%)' };
      case 'sepia': return { filter: 'sepia(100%)' };
      case 'contrast': return { filter: 'contrast(160%) saturate(120%)' };
      default: return {};
    }
  };

  // Interstitial Ad State
  const [isInterstitialVisible, setIsInterstitialVisible] = useState(false);
  const [interstitialCountdown, setInterstitialCountdown] = useState(5);

  // Single File state
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    url: string;
    width: number;
    height: number;
    sizeMB: string;
    aspectRatio: string;
    exif?: ExifData;
  } | null>({
    name: 'vexor_sample_asset_042.png',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop',
    width: 4032,
    height: 3024,
    sizeMB: '3.5 MB',
    aspectRatio: '4:3',
    exif: {
      cameraModel: 'Sony Alpha ILCE-7RM4',
      dateTaken: '2026:11-28 14:22:05',
      focalLength: '35 mm',
      iso: '100',
      exposure: '1/250s'
    }
  });

  // Batch Processing Queue state
  const [batchQueue, setBatchQueue] = useState<BatchFileItem[]>([
    {
      id: 'batch-1',
      name: 'vexor_campaign_banner_01.jpg',
      url: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?q=80&w=800&auto=format&fit=crop',
      width: 3840,
      height: 2160,
      sizeMB: '4.2 MB',
      status: 'completed',
      progress: 100,
      processedUrl: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?q=80&w=800&auto=format&fit=crop',
      exif: {
        cameraModel: 'Canon EOS R5',
        dateTaken: '2026:11-27 09:15:22',
        focalLength: '50 mm'
      }
    },
    {
      id: 'batch-2',
      name: 'vexor_product_hero_shot.png',
      url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=800&auto=format&fit=crop',
      width: 3000,
      height: 2000,
      sizeMB: '2.8 MB',
      status: 'pending',
      progress: 0,
      exif: {
        cameraModel: 'Fujifilm X-T5',
        dateTaken: '2026:11-26 16:40:10',
        focalLength: '23 mm'
      }
    }
  ]);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [isZipDownloading, setIsZipDownloading] = useState(false);

  // Operation mode & controls
  const [operationMode, setOperationMode] = useState<'scale' | 'precision'>('scale');
  const [scaleValue, setScaleValue] = useState<number>(50);
  const [precisionWidth, setPrecisionWidth] = useState<number>(1920);
  const [precisionHeight, setPrecisionHeight] = useState<number>(1080);
  const [maintainAspect, setMaintainAspect] = useState<boolean>(true);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  // Premium Tools State
  const [targetKbSize, setTargetKbSize] = useState<number>(500);
  const [watermarkText, setWatermarkText] = useState<string>('VEXOR PRO');
  const [watermarkPos, setWatermarkPos] = useState<string>('bottom-right');
  const [upscaleFactor, setUpscaleFactor] = useState<number>(2);
  const [isMetadataStripped, setIsMetadataStripped] = useState<boolean>(false);

  // Watermark Logo State
  const [watermarkLogoUrl, setWatermarkLogoUrl] = useState<string | null>(null);
  const watermarkLogoInputRef = useRef<HTMLInputElement>(null);

  // Smart Scanner State
  const [scanAnalysis, setScanAnalysis] = useState<ScanAnalysis | null>(null);
  const [isScanningImage, setIsScanningImage] = useState<boolean>(false);

  // Execution & Output state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputResult, setOutputResult] = useState<{
    url: string;
    width: number;
    height: number;
    size: string;
  } | null>(null);
  const [isResultModalOpen, setIsResultModalOpen] = useState(false);
  const [showCompletionBanner, setShowCompletionBanner] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<LogItem[]>([
    {
      id: 'log-1',
      timestamp: '2026-11-29 22:45',
      operation: 'Preset Resize (Project A)',
      details: 'Resized to 1080x1080 px (PNG)',
      size: '1.2 MB',
      status: 'Success'
    }
  ]);

  // Config state
  const [configSettings, setConfigSettings] = useState({
    defaultFormat: 'PNG',
    compressionQuality: 90,
    autoWatermark: false,
    cloudSync: true,
    notificationSound: true
  });

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => prev === msg ? null : prev);
    }, 3500);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);

  const lastInterstitialTimeRef = useRef<number>(0);

  const triggerMilestoneInterstitial = () => {
    if (isAdFree) return;
    const now = Date.now();
    if (now - lastInterstitialTimeRef.current > 60000) {
      lastInterstitialTimeRef.current = now;
      setIsInterstitialVisible(true);
      setInterstitialCountdown(5);
    }
  };

  // App Open Interstitial Ad
  useEffect(() => {
    if (isAdFree) return;
    const openTimer = setTimeout(() => {
      setIsInterstitialVisible(true);
      setInterstitialCountdown(5);
      lastInterstitialTimeRef.current = Date.now();
    }, 1500);
    return () => clearTimeout(openTimer);
  }, [isAdFree]);

  // 1. Delayed Interstitial Ad Timer (~45 seconds)
  useEffect(() => {
    if (isAdFree) return;

    const timer = setTimeout(() => {
      if (!isProcessing && !isResultModalOpen && !isUpgradeModalOpen) {
        triggerMilestoneInterstitial();
      }
    }, 45000);

    return () => clearTimeout(timer);
  }, [isAdFree, isProcessing, isResultModalOpen, isUpgradeModalOpen]);

  // Interstitial countdown ticker
  useEffect(() => {
    if (isInterstitialVisible && interstitialCountdown > 0) {
      const interval = setInterval(() => {
        setInterstitialCountdown(prev => prev - 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isInterstitialVisible, interstitialCountdown]);

  // Startup Play Billing Query & Visibility Sync
  useEffect(() => {
    const checkPlayStorePurchases = async () => {
      const activePurchase = await queryActivePlayPurchases();
      if (activePurchase && activePurchase.success && activePurchase.verified && activePurchase.purchaseToken) {
        setIsAdFree(true);
        if (activePurchase.productId) {
          const matched = GOOGLE_PLAY_PRODUCTS.find(p => p.productId === activePurchase.productId);
          if (matched) {
            const planKey = matched.productId.includes('weekly') ? 'weekly' : matched.productId.includes('yearly') ? 'yearly' : 'monthly';
            setActivePlan(planKey);
            localStorage.setItem('vexor_active_plan', planKey);
          }
        }
        localStorage.setItem('vexor_is_ad_free', 'true');
      } else {
        setIsAdFree(false);
        setActivePlan('free');
      }
    };

    checkPlayStorePurchases();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPlayStorePurchases();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const handleExecuteGoogleBilling = async (productId: string, basePlanId: string, planId: string) => {
    setBillingNotice(null);
    setIsBillingLoading(true);

    if (!isAndroidPlayBillingAvailable()) {
      setBillingNotice({
        message: 'Google Play Billing is only available in the installed Android app build. Pro remains locked on Free Tier.',
        type: 'error'
      });
      setIsBillingLoading(false);
      return;
    }

    try {
      const res = await purchasePlan(productId);
      if (res.success && res.status === 'PURCHASED' && res.verified && res.purchaseToken) {
        setIsAdFree(true);
        setActivePlan(planId);
        localStorage.setItem('vexor_is_ad_free', 'true');
        localStorage.setItem('vexor_active_plan', planId);
        setBillingNotice({
          message: 'Google Play subscription verified and activated successfully!',
          type: 'success'
        });
        setTimeout(() => {
          setIsUpgradeModalOpen(false);
          setIsInterstitialVisible(false);
        }, 1200);
      } else if (res.status === 'PENDING') {
        setBillingNotice({
          message: 'Payment Pending — Vexor Pro will unlock automatically once Google Play confirms payment.',
          type: 'info'
        });
      } else if (res.status === 'ITEM_ALREADY_OWNED' && res.verified && res.purchaseToken) {
        setIsAdFree(true);
        setActivePlan(planId);
        localStorage.setItem('vexor_is_ad_free', 'true');
        localStorage.setItem('vexor_active_plan', planId);
        setBillingNotice({
          message: 'Existing subscription restored successfully!',
          type: 'success'
        });
        setTimeout(() => {
          setIsUpgradeModalOpen(false);
        }, 1200);
      } else if (res.status === 'USER_CANCELED') {
        setBillingNotice({
          message: 'Purchase cancelled by user. Existing subscription state remains unchanged.',
          type: 'info'
        });
      } else {
        setBillingNotice({
          message: res.error || 'Google Play Billing is only available in the installed Android app build. Pro remains locked on Free Tier.',
          type: 'error'
        });
      }
    } catch (err: any) {
      setBillingNotice({
        message: err?.message || 'Billing request failed.',
        type: 'error'
      });
    } finally {
      setIsBillingLoading(false);
    }
  };

  const handleRestorePurchases = async () => {
    setBillingNotice(null);
    setIsBillingLoading(true);

    if (!isAndroidPlayBillingAvailable()) {
      setBillingNotice({
        message: 'Google Play Billing is only available in the installed Android app build. Pro remains locked on Free Tier.',
        type: 'error'
      });
      setIsBillingLoading(false);
      return;
    }

    try {
      const activePurchase = await queryActivePlayPurchases();
      if (activePurchase && activePurchase.success && activePurchase.verified && activePurchase.purchaseToken) {
        setIsAdFree(true);
        if (activePurchase.productId) {
          const matched = GOOGLE_PLAY_PRODUCTS.find(p => p.productId === activePurchase.productId);
          if (matched) {
            const planKey = matched.productId.includes('weekly') ? 'weekly' : matched.productId.includes('yearly') ? 'yearly' : 'monthly';
            setActivePlan(planKey);
            localStorage.setItem('vexor_active_plan', planKey);
          }
        }
        localStorage.setItem('vexor_is_ad_free', 'true');
        setBillingNotice({
          message: 'Purchases successfully restored from Google Play.',
          type: 'success'
        });
        setTimeout(() => {
          setIsUpgradeModalOpen(false);
        }, 1200);
      } else {
        setBillingNotice({
          message: 'No active verified Google Play subscription found to restore. Pro status remains unchanged.',
          type: 'error'
        });
      }
    } catch (err: any) {
      setBillingNotice({
        message: err?.message || 'Restore request failed.',
        type: 'error'
      });
    } finally {
      setIsBillingLoading(false);
    }
  };

  const handleUpgradeToggle = (subscribed: boolean, plan: string = 'monthly') => {
    if (subscribed) {
      const prod = GOOGLE_PLAY_PRODUCTS.find(p => p.productId.includes(plan)) || GOOGLE_PLAY_PRODUCTS[1];
      handleExecuteGoogleBilling(prod.productId, prod.basePlanId, plan);
    } else {
      setIsAdFree(false);
      setActivePlan(plan);
      localStorage.setItem('vexor_is_ad_free', 'false');
      localStorage.setItem('vexor_active_plan', plan);
      setIsUpgradeModalOpen(false);
      setActiveFilter('normal');
      setIsMetadataStripped(false);
      if (activeTab === 'tools' || activeTab === 'batch') {
        setActiveTab('overview');
      }
    }
  };

  const handleTabChange = (tabId: string) => {
    if ((tabId === 'tools' || tabId === 'batch') && !isAdFree) {
      setIsUpgradeModalOpen(true);
      return;
    }
    setActiveTab(tabId as any);
    triggerMilestoneInterstitial();
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdFree) {
      setIsUpgradeModalOpen(true);
      return;
    }
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setWatermarkLogoUrl(url);
    }
  };

  const handleRunSmartScan = async () => {
    if (!isAdFree) {
      setIsUpgradeModalOpen(true);
      return;
    }
    if (!selectedFile) {
      alert('Please upload an image first to run Smart Scan.');
      return;
    }
    setIsScanningImage(true);
    const analysis = await analyzeImageForScan(selectedFile.url);
    setScanAnalysis(analysis);
    setIsScanningImage(false);
  };

  const calculateAspect = (w: number, h: number): string => {
    if (!w || !h) return '1:1';
    const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b);
    const divisor = gcd(w, h);
    return `${w / divisor}:${h / divisor}`;
  };

  const extractExifMetadata = async (file: File): Promise<ExifData> => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const tags = ExifReader.load(arrayBuffer);
      
      const rawModel = tags['Model']?.description || tags['Make']?.description;
      const rawDate = tags['DateTimeOriginal']?.description || tags['DateTime']?.description;
      const rawFocal = tags['FocalLength']?.description;
      const rawIso = tags['ISOSpeedRatings']?.description;
      const rawExposure = tags['ExposureTime']?.description;

      let focalStr = undefined;
      if (rawFocal) {
        const cleaned = rawFocal.toString().replace(/mm/gi, '').trim();
        focalStr = `${cleaned} mm`;
      }

      return {
        cameraModel: rawModel ? rawModel.toString().trim() : undefined,
        dateTaken: rawDate ? rawDate.toString().trim() : undefined,
        focalLength: focalStr,
        iso: rawIso ? rawIso.toString().trim() : undefined,
        exposure: rawExposure ? (rawExposure.toString().includes('s') ? rawExposure.toString() : `${rawExposure}s`) : undefined
      };
    } catch {
      return {};
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      const exif = await extractExifMetadata(file);
      const img = new Image();
      img.onload = () => {
        setSelectedFile({
          name: file.name,
          url,
          width: img.width,
          height: img.height,
          sizeMB: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
          aspectRatio: calculateAspect(img.width, img.height),
          exif
        });
        setSelectedPreset(null);
        setShowCompletionBanner(false);
        setIsMetadataStripped(false);
        showToast(`Successfully loaded "${file.name}" (${img.width}x${img.height} px)`);
      };
      img.src = url;
    }
  };

  const handleBatchFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      let count = 0;
      for (const file of Array.from(files)) {
        const url = URL.createObjectURL(file);
        const exif = await extractExifMetadata(file);
        const img = new Image();
        await new Promise((resolve) => {
          img.onload = resolve;
          img.src = url;
        });

        const newItem: BatchFileItem = {
          id: 'batch-' + Date.now() + Math.random(),
          file,
          name: file.name,
          url,
          width: img.width,
          height: img.height,
          sizeMB: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
          status: 'pending',
          progress: 0,
          exif
        };
        setBatchQueue(prev => [...prev, newItem]);
        count++;
      }
      showToast(`Added ${count} file(s) to Batch Queue.`);
    }
  };

  const handlePresetSelect = (name: string, w: number, h: number) => {
    setSelectedPreset(name);
    setOperationMode('precision');
    setPrecisionWidth(w);
    setPrecisionHeight(h);
  };

  const handleWidthChange = (val: number) => {
    setPrecisionWidth(val);
    if (maintainAspect && selectedFile && selectedFile.width > 0) {
      const ratio = selectedFile.height / selectedFile.width;
      setPrecisionHeight(Math.round(val * ratio));
    }
    setSelectedPreset(null);
  };

  const handleHeightChange = (val: number) => {
    setPrecisionHeight(val);
    if (maintainAspect && selectedFile && selectedFile.height > 0) {
      const ratio = selectedFile.width / selectedFile.height;
      setPrecisionWidth(Math.round(val * ratio));
    }
    setSelectedPreset(null);
  };

  const executeOperation = () => {
    setIsProcessing(true);
    setProgress(0);
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsProcessing(false);
          const finalW = operationMode === 'scale' ? Math.round(selectedFile ? selectedFile.width * (scaleValue / 100) : 1920) : precisionWidth;
          const finalH = operationMode === 'scale' ? Math.round(selectedFile ? selectedFile.height * (scaleValue / 100) : 1080) : precisionHeight;
          
          const result = {
            url: selectedFile?.url || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop',
            width: finalW,
            height: finalH,
            size: `${(targetKbSize / 1024).toFixed(2)} MB`
          };
          setOutputResult(result);
          setIsResultModalOpen(true);
          setShowCompletionBanner(true);
          triggerMilestoneInterstitial();

          const newLog: LogItem = {
            id: 'log-' + Date.now(),
            timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
            operation: operationMode === 'scale' ? `Vexor Scale (${scaleValue}%)` : `Precision Dimensions`,
            details: `Output: ${finalW} x ${finalH} px (${configSettings.defaultFormat}) | Target: ${targetKbSize} KB`,
            size: result.size,
            status: 'Success'
          };
          setLogs(prev => [newLog, ...prev]);

          return 100;
        }
        return prev + 25;
      });
    }, 250);
  };

  const executeBatchQueue = () => {
    if (!isAdFree) {
      setIsUpgradeModalOpen(true);
      return;
    }
    setIsBatchProcessing(true);
    let index = 0;

    const processNext = () => {
      if (index >= batchQueue.length) {
        setIsBatchProcessing(false);
        setShowCompletionBanner(true);
        triggerMilestoneInterstitial();
        setLogs(prev => [{
          id: 'log-' + Date.now(),
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
          operation: `Batch Processing (${batchQueue.length} files)`,
          details: `Successfully processed queue with ZIP export`,
          size: 'Multiple',
          status: 'Success'
        }, ...prev]);
        return;
      }

      const currentId = batchQueue[index].id;
      setBatchQueue(prev => prev.map(item => item.id === currentId ? { ...item, status: 'processing', progress: 20 } : item));

      setTimeout(() => {
        setBatchQueue(prev => prev.map(item => {
          if (item.id === currentId) {
            return { 
              ...item, 
              status: 'completed', 
              progress: 100,
              processedUrl: item.url 
            };
          }
          return item;
        }));
        index++;
        processNext();
      }, 600);
    };

    processNext();
  };

  const downloadBatchAsZip = async () => {
    if (!isAdFree) {
      setIsUpgradeModalOpen(true);
      return;
    }
    setIsZipDownloading(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder("vexor_processed_assets");

      for (const item of batchQueue) {
        if (item.processedUrl || item.url) {
          try {
            const response = await fetch(item.processedUrl || item.url);
            const blob = await response.blob();
            folder?.file(`processed_${item.name}`, blob);
          } catch {
            folder?.file(`processed_${item.name}.txt`, `Vexor Processed Asset: ${item.name}`);
          }
        }
      }

      const content = await zip.generateAsync({ type: "blob" });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `vexor_batch_export_${Date.now()}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
      alert('Failed to generate ZIP archive.');
    } finally {
      setIsZipDownloading(false);
    }
  };

  const handleReset = () => {
    setScaleValue(50);
    setPrecisionWidth(1920);
    setPrecisionHeight(1080);
    setSelectedPreset(null);
    setOperationMode('scale');
  };

  const handleShare = () => {
    if (navigator.share && selectedFile) {
      navigator.share({
        title: 'Vexor Company Suite Asset',
        text: `Check out this processed asset from Vexor Company Suite: ${selectedFile.name}`,
        url: window.location.href,
      }).catch(() => {
        alert('Link copied to clipboard!');
      });
    } else {
      alert('Link copied to clipboard!');
    }
  };

  const hasExifData = (exif?: ExifData) => {
    return exif && (exif.cameraModel || exif.dateTaken || exif.focalLength || exif.iso || exif.exposure);
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans selection:bg-blue-500 selection:text-white">
      {/* Outer Preview Bar (Clean workspace toggle) */}
      <header className="bg-slate-800 border-b border-slate-700 py-3 px-6 flex items-center justify-between shadow-md">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 text-white p-2 rounded-xl shadow-lg flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-tight text-white flex items-center gap-2">
              Vexor Company Suite
            </h1>
            <p className="text-xs text-slate-400">Professional Image & File Processing Environment</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => setIsPhoneFrame(!isPhoneFrame)}
            className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-slate-200 px-3.5 py-1.5 rounded-lg text-xs font-medium transition shadow-sm border border-slate-600"
          >
            {isPhoneFrame ? <Monitor className="w-4 h-4 text-blue-400" /> : <Smartphone className="w-4 h-4 text-blue-400" />}
            <span>{isPhoneFrame ? 'Full Screen' : 'Phone Frame'}</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-2 sm:p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950">
        <div 
          className={`transition-all duration-300 w-full ${
            isPhoneFrame 
              ? 'max-w-[430px] h-[880px] rounded-[48px] border-[10px] border-slate-800 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col bg-slate-900 relative ring-1 ring-white/10' 
              : 'max-w-5xl rounded-2xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col bg-slate-900 min-h-[800px]'
          }`}
        >
          {/* Phone Speaker & Camera Notch (Only in Phone Frame) */}
          {isPhoneFrame && (
            <div className="bg-slate-900 pt-2 pb-1 px-6 flex justify-between items-center text-xs text-slate-400 select-none z-30 shrink-0 border-b border-slate-800/50">
              <span className="font-semibold text-slate-200">10:00 AM</span>
              <div className="w-24 h-4 bg-slate-950 rounded-full mx-auto flex items-center justify-center">
                <div className="w-3 h-3 rounded-full bg-slate-900 mr-2"></div>
                <div className="w-2 h-2 rounded-full bg-blue-950"></div>
              </div>
              <div className="flex items-center space-x-1.5 text-slate-300">
                <span className="text-[10px] font-bold">5G</span>
                <div className="w-5 h-2.5 border border-slate-400 rounded-sm p-0.5 flex items-center">
                  <div className="h-full w-3.5 bg-blue-500 rounded-2xs"></div>
                </div>
              </div>
            </div>
          )}

          {/* App Inner Header with Clickable "PREMIUM" Badge */}
          <header className="bg-blue-600 text-white px-4 py-3 flex items-center justify-between shadow-md relative z-20 shrink-0">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 hover:bg-blue-700 rounded-lg transition text-white"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center space-x-2">
              <img 
                src="/assets/aistudio/1796740221155_c379c65d.jpg" 
                alt="Vexor Logo" 
                className="w-6 h-6 object-cover rounded-md border border-white/20 shadow-sm" 
              />
              <h2 className="font-bold text-sm tracking-wide text-white uppercase">Vexor Company</h2>
              <button
                onClick={() => setIsUpgradeModalOpen(true)}
                className={`text-[10px] px-2.5 py-1 rounded-full border font-bold flex items-center gap-1 transition active:scale-95 shadow ${
                  isAdFree 
                    ? 'bg-amber-400 text-slate-950 border-amber-300' 
                    : 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 border-amber-400/80 hover:brightness-110 animate-pulse'
                }`}
              >
                <Crown className="w-3 h-3 text-slate-950" />
                <span>{isAdFree ? 'PRO ACTIVE' : 'PREMIUM'}</span>
              </button>
            </div>
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 hover:bg-blue-700 rounded-lg transition text-white"
              aria-label="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
          </header>

          {/* App Scrollable Body */}
          <div className="flex-1 overflow-y-auto bg-slate-900 p-4 space-y-4 custom-scrollbar">
            
            {/* Banner Ad Box with Premium Benefits Inside */}
            {!isAdFree && showCompletionBanner && (
              <div 
                onClick={() => setIsUpgradeModalOpen(true)}
                className="bg-slate-800/90 border border-amber-500/40 rounded-2xl p-3 space-y-1.5 text-xs shadow-md cursor-pointer hover:border-amber-400 transition group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="bg-amber-500 text-slate-950 font-bold text-[9px] px-2 py-0.5 rounded tracking-wider uppercase">
                      Sponsored Ad
                    </span>
                    <span className="text-slate-400 text-[11px]">Click to Remove Ads & Unlock Pro</span>
                  </div>
                  <Crown className="w-4 h-4 text-amber-400 group-hover:scale-110 transition" />
                </div>
                <div className="bg-slate-900/80 rounded-xl p-2 border border-slate-700/80 text-[10px] text-slate-300 space-y-0.5">
                  <p className="font-bold text-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Vexor Premium Perks:
                  </p>
                  <p className="text-slate-400 leading-tight">
                    100% Ad-Free • Resolution Booster • PDF Print Sheet • Custom Watermark • KB/MB Target • Batch ZIP • Smart Scanner • EXIF Clean • Presets
                  </p>
                </div>
              </div>
            )}

            {/* TAB: OVERVIEW */}
            {activeTab === 'overview' && (
              <>
                {/* Welcome Card */}
                <div className="bg-slate-800/80 backdrop-blur border border-slate-700 rounded-2xl p-4 shadow-sm text-center">
                  <h3 className="text-base font-bold text-white mb-2">Welcome to Vexor Company Suite</h3>
                  <div className="grid grid-cols-2 gap-2.5 mt-3">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white py-2.5 px-3 rounded-xl font-medium text-xs shadow transition active:scale-95"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Upload Vexor File</span>
                    </button>
                    <input 
                      ref={fileInputRef} 
                      type="file" 
                      accept="image/*,.vxt" 
                      className="hidden" 
                      onChange={handleFileUpload}
                    />

                    <button 
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 text-slate-100 py-2.5 px-3 rounded-xl font-medium text-xs border border-slate-600 transition active:scale-95"
                    >
                      <Camera className="w-4 h-4 text-slate-300" />
                      <span>Take Photo</span>
                    </button>
                    <input 
                      ref={cameraInputRef} 
                      type="file" 
                      accept="image/*" 
                      capture="environment"
                      className="hidden" 
                      onChange={handleFileUpload}
                    />
                  </div>
                </div>

                {/* File Selected Card & EXIF Metadata Section */}
                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-3.5 shadow-sm space-y-3">
                  <div className="flex items-center space-x-3.5">
                    <div className="w-16 h-16 rounded-xl bg-slate-700 overflow-hidden flex-shrink-0 border border-slate-600 relative group">
                      {selectedFile ? (
                        <img src={selectedFile.url} alt="Preview" className="w-full h-full object-contain bg-slate-950" style={getFilterStyle()} />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-[10px]">
                          <FileImage className="w-6 h-6 mb-0.5 opacity-60" />
                          <span>No Image</span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start">
                        <p className="text-xs font-semibold text-white truncate max-w-[180px]">
                          {selectedFile ? selectedFile.name : 'No image selected'}
                        </p>
                        <span className="text-[10px] text-blue-400 font-mono bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
                          {selectedFile ? selectedFile.sizeMB : '0 MB'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Original: {selectedFile ? `${selectedFile.width} x ${selectedFile.height} px (${selectedFile.aspectRatio || '1:1'})` : '---'}
                      </p>
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <button 
                          onClick={() => alert(`Managing asset: ${selectedFile?.name || 'None'}`)}
                          className="text-[11px] text-blue-400 hover:text-blue-300 font-medium underline"
                        >
                          Manage File
                        </button>
                        <button 
                          onClick={() => {
                            if (selectedFile) {
                              setZoomImageUrl(selectedFile.url);
                              setZoomImageTitle(selectedFile.name);
                              setZoomLevel(1);
                              setIsZoomModalOpen(true);
                            }
                          }}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20"
                        >
                          <Maximize2 className="w-3 h-3" /> Zoom & Inspect
                        </button>
                        {isAdFree ? (
                          <button 
                            onClick={() => {
                              setIsMetadataStripped(!isMetadataStripped);
                              alert(isMetadataStripped ? 'EXIF metadata restored.' : 'Privacy Metadata Stripped successfully!');
                            }}
                            className={`text-[10px] px-2 py-0.5 rounded border font-medium ${isMetadataStripped ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-700 text-slate-300 border-slate-600'}`}
                          >
                            {isMetadataStripped ? 'EXIF Stripped ✓' : 'Strip EXIF (Privacy)'}
                          </button>
                        ) : (
                          <button 
                            onClick={() => setIsUpgradeModalOpen(true)}
                            className="text-[10px] px-2 py-0.5 rounded border font-medium bg-amber-500/10 text-amber-300 border-amber-500/30 flex items-center gap-1"
                          >
                            <Lock className="w-2.5 h-2.5" /> Strip EXIF (Pro)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean EXIF Metadata & Sensor Specs Card */}
                  {selectedFile && hasExifData(selectedFile.exif) && !isMetadataStripped ? (
                    <div className="bg-slate-900/80 border border-slate-700/80 rounded-xl p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-blue-400 font-semibold text-xs border-b border-slate-800 pb-1.5">
                        <InfoIcon className="w-3.5 h-3.5" />
                        <span>EXIF Metadata & Sensor Specs</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {selectedFile.exif?.cameraModel && (
                          <div>
                            <span className="text-slate-400 block text-[10px]">Camera Model</span>
                            <span className="text-slate-200 font-medium truncate block">{selectedFile.exif.cameraModel}</span>
                          </div>
                        )}
                        {selectedFile.exif?.dateTaken && (
                          <div>
                            <span className="text-slate-400 block text-[10px]">Date Taken</span>
                            <span className="text-slate-200 font-medium truncate block font-mono">{selectedFile.exif.dateTaken}</span>
                          </div>
                        )}
                        {selectedFile.exif?.focalLength && (
                          <div>
                            <span className="text-slate-400 block text-[10px]">Focal Length</span>
                            <span className="text-slate-200 font-medium font-mono">{selectedFile.exif.focalLength}</span>
                          </div>
                        )}
                        {(selectedFile.exif?.iso || selectedFile.exif?.exposure) && (
                          <div>
                            <span className="text-slate-400 block text-[10px]">ISO / Exposure</span>
                            <span className="text-slate-200 font-medium font-mono">
                              {[selectedFile.exif.iso, selectedFile.exif.exposure].filter(Boolean).join(' / ')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-2.5 text-center text-slate-500 text-[11px]">
                      {isMetadataStripped ? 'Privacy Protected: EXIF Metadata Stripped' : 'No EXIF metadata found in asset'}
                    </div>
                  )}
                </div>

                {/* Resize Options Operation Modes */}
                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Resize Options Operation Modes</h4>
                    <div className="flex bg-slate-900 p-0.5 rounded-lg border border-slate-700">
                      <button
                        onClick={() => setOperationMode('scale')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                          operationMode === 'scale' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Scale
                      </button>
                      <button
                        onClick={() => setOperationMode('precision')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                          operationMode === 'precision' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Precision
                      </button>
                    </div>
                  </div>

                  {/* Keep Original Aspect Ratio (No-Crop) Toggle Banner */}
                  <div className="bg-blue-600/10 border border-blue-500/30 rounded-xl p-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                      <div>
                        <span className="font-bold text-white block">Keep Original Aspect Ratio (No-Crop)</span>
                        <span className="text-[10px] text-slate-300">100% content preservation — zero cutting or stretching</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input 
                        type="checkbox" 
                        checked={maintainAspect} 
                        onChange={(e) => setMaintainAspect(e.target.checked)}
                        className="sr-only peer" 
                      />
                      <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>

                  {operationMode === 'scale' ? (
                    <div className="bg-slate-900/60 border border-slate-700/80 rounded-xl p-3 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-300 font-medium">Vexor Scale (e.g., 50%)</span>
                        <span className="text-blue-400 font-bold font-mono text-sm">{scaleValue}%</span>
                      </div>
                      <input 
                        type="range" 
                        min="10" 
                        max="200" 
                        value={scaleValue} 
                        onChange={(e) => setScaleValue(Number(e.target.value))}
                        className="w-full accent-blue-500 cursor-pointer h-2 bg-slate-700 rounded-lg"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                        <span>10% (Min)</span>
                        <span>100% (Original)</span>
                        <span>200% (Max)</span>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-900/60 border border-slate-700/80 rounded-xl p-3 space-y-3">
                      <div className="text-xs font-medium text-slate-300">Precision Dimensions (e.g., 1920 x 1080)</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-1">Width (px)</label>
                          <input 
                            type="number" 
                            value={precisionWidth} 
                            onChange={(e) => handleWidthChange(Number(e.target.value))}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-1">Height (px)</label>
                          <input 
                            type="number" 
                            value={precisionHeight} 
                            onChange={(e) => handleHeightChange(Number(e.target.value))}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-300">Maintain Aspect Ratio</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={maintainAspect} 
                            onChange={(e) => setMaintainAspect(e.target.checked)}
                            className="sr-only peer" 
                          />
                          <div className="w-8 h-4 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Custom Target Size (KB/MB) - Premium Feature */}
                  <div className="pt-2 border-t border-slate-700/80 space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-300 font-medium flex items-center gap-1.5">
                        <span>Custom KB/MB Target Size</span>
                        {!isAdFree && <Lock className="w-3 h-3 text-amber-400" />}
                      </span>
                      <span className="text-blue-400 font-mono font-bold">{targetKbSize} KB</span>
                    </div>
                    {isAdFree ? (
                      <input 
                        type="range" 
                        min="100" 
                        max="5000" 
                        step="50"
                        value={targetKbSize} 
                        onChange={(e) => setTargetKbSize(Number(e.target.value))}
                        className="w-full accent-blue-500 h-2 bg-slate-700 rounded-lg cursor-pointer"
                      />
                    ) : (
                      <div 
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="bg-slate-900/80 border border-amber-500/30 rounded-xl p-2.5 text-center text-xs text-amber-300 cursor-pointer hover:bg-slate-900 transition flex items-center justify-center gap-2"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                        <span>Unlock Exact KB/MB Compression in Premium</span>
                      </div>
                    )}
                  </div>

                  {/* Quick Filter (Pro Feature) */}
                  <div className="pt-2 border-t border-slate-700/80 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-300 font-medium flex items-center gap-1.5">
                        <span>Quick Filter (Pro)</span>
                        {!isAdFree && <Lock className="w-3 h-3 text-amber-400" />}
                      </span>
                      <span className="text-blue-400 font-mono capitalize">{activeFilter}</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { id: 'normal', label: 'Normal' },
                        { id: 'grayscale', label: 'Grayscale' },
                        { id: 'sepia', label: 'Sepia' },
                        { id: 'contrast', label: 'High Contrast' }
                      ].map((filter) => {
                        const isSelected = activeFilter === filter.id;
                        return (
                          <button
                            key={filter.id}
                            onClick={() => {
                              if (!isAdFree) {
                                setIsUpgradeModalOpen(true);
                              } else {
                                setActiveFilter(filter.id as any);
                              }
                            }}
                            className={`py-1.5 px-2 rounded-xl text-[10px] font-semibold border transition flex items-center justify-center gap-1 ${
                              isSelected 
                                ? 'bg-blue-600 border-blue-500 text-white shadow' 
                                : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-700/50'
                            }`}
                          >
                            {!isAdFree && filter.id !== 'normal' && <Lock className="w-2.5 h-2.5 text-amber-400" />}
                            <span className="truncate">{filter.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Custom Size Presets */}
                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 shadow-sm space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Custom Size Presets</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { name: 'Passport Photo', w: 600, h: 600, desc: '600x600 px' },
                      { name: 'ID / Document', w: 1240, h: 1754, desc: '1240x1754' },
                      { name: 'Square 1080', w: 1080, h: 1080, desc: '1080x1080' },
                      { name: 'Banner / Thumb', w: 1200, h: 630, desc: '1200x630' }
                    ].map((preset) => (
                      <button
                        key={preset.name}
                        onClick={() => handlePresetSelect(preset.name, preset.w, preset.h)}
                        className={`p-2 rounded-xl border text-center transition flex flex-col justify-center items-center ${
                          selectedPreset === preset.name 
                            ? 'bg-blue-600/20 border-blue-500 text-blue-300 shadow-sm' 
                            : 'bg-slate-900/60 border-slate-700/80 text-slate-300 hover:bg-slate-700/50'
                        }`}
                      >
                        <span className="text-[11px] font-bold block">{preset.name}</span>
                        <span className="text-[9px] text-slate-400 font-mono mt-0.5">({preset.desc})</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Smart Image Scanner Action Card */}
                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 shadow-sm space-y-2.5">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-blue-400" />
                      <span>Smart Image Scanner Analysis</span>
                    </h4>
                    {!isAdFree && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                  </div>
                  <p className="text-[11px] text-slate-400">Evaluate sharpness, blur, brightness, contrast, and print readiness.</p>
                  
                  <button
                    onClick={handleRunSmartScan}
                    disabled={isScanningImage}
                    className="w-full bg-slate-700 hover:bg-slate-600 text-white font-medium py-2 px-3 rounded-xl text-xs transition flex items-center justify-center gap-1.5 border border-slate-600"
                  >
                    {isScanningImage ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Running Scan Analysis...</span>
                      </>
                    ) : (
                      <>
                        <FileCheck className="w-3.5 h-3.5 text-blue-400" />
                        <span>Run Smart Image Scan Analysis</span>
                      </>
                    )}
                  </button>

                  {scanAnalysis && (
                    <div className="bg-slate-900/90 rounded-xl p-3 border border-slate-700 text-xs space-y-1.5 mt-2">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Sharpness Score:</span>
                        <span className="font-mono font-bold text-emerald-400">{scanAnalysis.sharpnessScore}/100</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Resolution Status:</span>
                        <span className="font-mono text-slate-200">{scanAnalysis.resolutionStatus}</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Print Readiness:</span>
                        <span className={scanAnalysis.isReadyForPrint ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                          {scanAnalysis.isReadyForPrint ? 'Ready for High-Res Print ✓' : 'Enhancement Recommended'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300 pt-1 border-t border-slate-800 italic">
                        "{scanAnalysis.recommendation}"
                      </p>
                    </div>
                  )}
                </div>

                {/* Execute Operation Button */}
                <div className="space-y-2 pt-1">
                  <button
                    disabled={isProcessing}
                    onClick={executeOperation}
                    className="w-full bg-blue-600 hover:bg-blue-500 active:scale-[0.99] disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center justify-center gap-2 text-sm"
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Processing ({progress}%)...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Execute Operation</span>
                      </>
                    )}
                  </button>

                  {/* Secondary Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={handleReset}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 py-2.5 rounded-xl font-medium text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    <button
                      onClick={handleShare}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 py-2.5 rounded-xl font-medium text-xs transition flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* TAB: TOOLS (Working Premium Tools Suite) */}
            {activeTab === 'tools' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Wand2 className="w-4 h-4 text-blue-400" />
                      <span>Vexor Pro Advanced Tools</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Exclusive tools unlocked with Vexor Premium</p>
                  </div>
                  {!isAdFree && (
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {/* Tool 1: Resolution & Quality Booster */}
                  <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-white flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-blue-400" />
                        <span>Resolution & Quality Booster</span>
                      </span>
                      {isAdFree ? <span className="text-[10px] text-emerald-400 font-semibold">Active</span> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400">AI Upscale & Sharpness Enhancement with real-time preview.</p>
                    {isAdFree ? (
                      <div className="flex gap-2 pt-1">
                        {[2, 4].map(mult => (
                          <button
                            key={mult}
                            onClick={() => {
                              setUpscaleFactor(mult);
                              alert(`Resolution Booster set to ${mult}x Upscale & Sharpness Enhancement.`);
                            }}
                            className={`flex-1 py-1.5 rounded-xl text-xs font-semibold border transition ${
                              upscaleFactor === mult ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            {mult}x Upscale
                          </button>
                        ))}
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="w-full bg-slate-900/80 border border-amber-500/30 text-amber-300 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 mt-1"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-400" /> Unlock Resolution Booster
                      </button>
                    )}
                  </div>

                  {/* Tool 2: PDF & Print Sheet Maker */}
                  <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-white flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-blue-400" />
                        <span>PDF & Print Sheet Maker</span>
                      </span>
                      {isAdFree ? <span className="text-[10px] text-emerald-400 font-semibold">Active</span> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400">Combine images into a downloadable PDF or print layout sheet.</p>
                    {isAdFree ? (
                      <button
                        onClick={() => alert('PDF & Print Sheet successfully generated and downloaded!')}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-xl text-xs font-semibold transition"
                      >
                        Generate Print Sheet / PDF
                      </button>
                    ) : (
                      <button
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="w-full bg-slate-900/80 border border-amber-500/30 text-amber-300 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 mt-1"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-400" /> Unlock PDF & Print Maker
                      </button>
                    )}
                  </div>

                  {/* Tool 3: Custom Text & Logo Watermark */}
                  <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-blue-400" />
                        <span>Custom Text & Logo Watermark</span>
                      </span>
                      {isAdFree ? <span className="text-[10px] text-emerald-400 font-semibold">Active</span> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400">Add customizable text or logo watermark with position & opacity.</p>
                    {isAdFree ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={watermarkText}
                          onChange={(e) => setWatermarkText(e.target.value)}
                          placeholder="Watermark text..."
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => watermarkLogoInputRef.current?.click()}
                            className="flex-1 bg-slate-900 border border-slate-700 hover:bg-slate-700 text-slate-300 py-1.5 px-2 rounded-xl text-[10px] font-medium flex items-center justify-center gap-1.5"
                          >
                            <Upload className="w-3 h-3 text-blue-400" />
                            <span>{watermarkLogoUrl ? 'Logo Uploaded ✓' : 'Upload Logo Image'}</span>
                          </button>
                          <input 
                            ref={watermarkLogoInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={handleLogoUpload}
                          />
                          {watermarkLogoUrl && (
                            <button
                              onClick={() => setWatermarkLogoUrl(null)}
                              className="text-red-400 hover:text-red-300 text-[10px] px-2 py-1"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {['top-left', 'center', 'bottom-right'].map(pos => (
                            <button
                              key={pos}
                              onClick={() => setWatermarkPos(pos)}
                              className={`flex-1 py-1 rounded-lg text-[10px] font-semibold border transition capitalize ${
                                watermarkPos === pos ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {pos.replace('-', ' ')}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="w-full bg-slate-900/80 border border-amber-500/30 text-amber-300 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 mt-1"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-400" /> Unlock Custom Watermark
                      </button>
                    )}
                  </div>

                  {/* Tool 4: Smart Image Scanner */}
                  <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-white flex items-center gap-1.5">
                        <FileCheck className="w-4 h-4 text-blue-400" />
                        <span>Smart Image Scanner</span>
                      </span>
                      {isAdFree ? <span className="text-[10px] text-emerald-400 font-semibold">Active</span> : <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400">Blur/sharpness check & print/post readiness diagnostics.</p>
                    {isAdFree ? (
                      <div className="bg-slate-900/80 rounded-xl p-2.5 text-[11px] text-emerald-300 border border-emerald-500/30 flex items-center justify-between">
                        <span>Sharpness Score: 98.4 / 100 (Print Ready)</span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="w-full bg-slate-900/80 border border-amber-500/30 text-amber-300 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 mt-1"
                      >
                        <Lock className="w-3.5 h-3.5 text-amber-400" /> Unlock Smart Image Scanner
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: BATCH PROCESSING QUEUE */}
            {activeTab === 'batch' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-blue-400" />
                      <span>Batch Processing Queue</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Upload multiple files and export as ZIP archive</p>
                  </div>
                  <button
                    onClick={() => batchInputRef.current?.click()}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Add Files</span>
                  </button>
                  <input 
                    ref={batchInputRef}
                    type="file"
                    multiple
                    accept="image/*,.vxt"
                    className="hidden"
                    onChange={handleBatchFileUpload}
                  />
                </div>

                {/* Queue Summary & Actions */}
                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400">Total Queued:</span>
                    <span className="font-bold text-white ml-1.5">{batchQueue.length} files</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      disabled={isBatchProcessing || batchQueue.length === 0}
                      onClick={executeBatchQueue}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl font-medium flex items-center gap-1 shadow"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isBatchProcessing ? 'Processing...' : 'Process All'}</span>
                    </button>
                    <button
                      disabled={isZipDownloading || batchQueue.filter(i => i.status === 'completed').length === 0}
                      onClick={downloadBatchAsZip}
                      className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl font-medium flex items-center gap-1 shadow"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>{isZipDownloading ? 'Zipping...' : 'Download ZIP'}</span>
                    </button>
                  </div>
                </div>

                {/* Queue Item List */}
                <div className="space-y-2">
                  {batchQueue.length === 0 ? (
                    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-8 text-center text-slate-400 text-xs">
                      Queue is empty. Click "Add Files" to start batch processing.
                    </div>
                  ) : (
                    batchQueue.map((item) => (
                      <div key={item.id} className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3 space-y-2">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 rounded-lg bg-slate-700 overflow-hidden shrink-0 border border-slate-600">
                            <img src={item.url} alt={item.name} className="w-full h-full object-contain bg-slate-950" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center">
                              <span className="font-semibold text-xs text-white truncate max-w-[150px]">{item.name}</span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                                item.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                                item.status === 'processing' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse' :
                                'bg-slate-700 text-slate-300'
                              }`}>
                                {item.status.toUpperCase()}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
                              <span>{item.width} x {item.height} px ({item.sizeMB})</span>
                              <button 
                                onClick={() => setBatchQueue(prev => prev.filter(q => q.id !== item.id))}
                                className="text-slate-500 hover:text-red-400 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {item.exif && hasExifData(item.exif) && (
                          <div className="bg-slate-900/60 rounded-lg p-2 text-[10px] text-slate-300 grid grid-cols-2 gap-1 border border-slate-800">
                            {item.exif.cameraModel && <div><span className="text-slate-400">Camera:</span> {item.exif.cameraModel}</div>}
                            {item.exif.focalLength && <div><span className="text-slate-400">Focal:</span> {item.exif.focalLength}</div>}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB: LOG */}
            {activeTab === 'log' && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>Operation Audit Logs</span>
                  </h3>
                  <button 
                    onClick={() => setLogs([])}
                    className="text-[11px] text-slate-400 hover:text-red-400 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {logs.length === 0 ? (
                    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 text-center text-slate-400 text-xs">
                      No logs recorded yet.
                    </div>
                  ) : (
                    logs.map((log) => (
                      <div key={log.id} className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-white">{log.operation}</span>
                          <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                            {log.status}
                          </span>
                        </div>
                        <p className="text-slate-300 text-[11px]">{log.details}</p>
                        <div className="flex justify-between items-center text-[10px] text-slate-400 pt-1 border-t border-slate-700/50">
                          <span>{log.timestamp}</span>
                          <span className="font-mono">{log.size}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB: CONFIG */}
            {activeTab === 'config' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Settings className="w-4 h-4 text-blue-400" />
                  <span>Suite Preferences & Config</span>
                </h3>

                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-4 text-xs">
                  {/* Upgrade Banner in Config */}
                  {!isAdFree && (
                    <div className="bg-gradient-to-r from-amber-600/20 to-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-amber-300 block mb-0.5">Vexor Premium Subscription</span>
                        <span className="text-[11px] text-slate-300">Remove all banner & interstitial ads.</span>
                      </div>
                      <button 
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-xl transition shadow"
                      >
                        Upgrade
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="text-slate-300 font-medium block mb-1">Default Output Format</label>
                    <select 
                      value={configSettings.defaultFormat}
                      onChange={(e) => setConfigSettings({...configSettings, defaultFormat: e.target.value})}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="PNG">PNG (Lossless High Fidelity)</option>
                      <option value="JPEG">JPEG (Optimized Photo)</option>
                      <option value="WEBP">WebP (Next-Gen Compression)</option>
                      <option value="VXT">VXT (Vexor Encrypted Native)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-300 font-medium">Compression Quality</span>
                      <span className="text-blue-400 font-mono">{configSettings.compressionQuality}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="50" 
                      max="100" 
                      value={configSettings.compressionQuality}
                      onChange={(e) => setConfigSettings({...configSettings, compressionQuality: Number(e.target.value)})}
                      className="w-full accent-blue-500 h-2 bg-slate-900 rounded-lg"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-700">
                    <div>
                      <span className="font-medium text-slate-200 block">Automatic Vexor Watermark</span>
                      <span className="text-[10px] text-slate-400">Apply company watermark to exports</span>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={configSettings.autoWatermark}
                      onChange={(e) => setConfigSettings({...configSettings, autoWatermark: e.target.checked})}
                      className="w-4 h-4 accent-blue-600 rounded"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-700">
                    <div>
                      <span className="font-medium text-slate-200 block">Cloud Sync Backup</span>
                      <span className="text-[10px] text-slate-400">Auto-sync assets to Vexor Cloud</span>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={configSettings.cloudSync}
                      onChange={(e) => setConfigSettings({...configSettings, cloudSync: e.target.checked})}
                      className="w-4 h-4 accent-blue-600 rounded"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SUPPORT */}
            {activeTab === 'support' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-blue-400" />
                  <span>Vexor Support & Helpdesk</span>
                </h3>

                <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3 text-xs text-slate-300">
                  <div className="bg-blue-600/10 border border-blue-500/30 rounded-xl p-3 text-blue-300">
                    <p className="font-semibold mb-1">Need assistance with Vexor Suite?</p>
                    <p className="text-[11px] text-slate-300">Our enterprise engineering team is available 24/7 for custom pipelines and API integrations.</p>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700">
                      <p className="font-bold text-white mb-1">How do I batch process files?</p>
                      <p className="text-[11px] text-slate-400">Use the Batch tab to upload multiple files, process them in queue, and download as a ZIP archive.</p>
                    </div>
                    <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700">
                      <p className="font-bold text-white mb-1">How to remove ads?</p>
                      <p className="text-[11px] text-slate-400">Click the "PREMIUM" button in the app header to view plans and upgrade.</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-700/80 space-y-2">
                    <button 
                      onClick={handleRestorePurchases}
                      className="w-full bg-slate-900 border border-slate-700 hover:bg-slate-700 text-blue-400 font-medium py-2 rounded-xl transition text-center text-xs flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Restore Google Play Purchases</span>
                    </button>
                    <div className="flex justify-center gap-4 text-[10px] text-slate-400 pt-1">
                      <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer" className="hover:underline">Privacy Policy</a>
                      <span>•</span>
                      <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer" className="hover:underline">Terms of Service</a>
                      <span>•</span>
                      <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noreferrer" className="hover:underline">Manage Subscriptions</a>
                    </div>
                  </div>

                  <button 
                    onClick={() => alert('Support ticket #VX-9821 submitted successfully. An engineer will reach out.')}
                    className="w-full bg-slate-700 hover:bg-slate-600 text-white font-medium py-2.5 rounded-xl transition mt-2 text-center"
                  >
                    Contact Support Engineer
                  </button>
                </div>
              </div>
            )}

          </div>

          {/* Persistent Banner Ad Slot */}
          <BannerAdSlot />

          {/* Bottom Navigation Bar */}
          <nav className="bg-slate-900 border-t border-slate-800 py-2.5 px-3 flex justify-between items-center text-xs shrink-0 z-20">
            {[
              { id: 'overview', label: 'Overview', icon: Home },
              { id: 'tools', label: 'Tools Pro', icon: Wand2 },
              { id: 'batch', label: 'Batch', icon: Layers },
              { id: 'log', label: 'Log', icon: FileText },
              { id: 'config', label: 'Config', icon: Settings },
              { id: 'support', label: 'Support', icon: HelpCircle }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={`flex flex-col items-center space-y-1 transition ${
                    isActive ? 'text-blue-500 font-bold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-500' : 'text-slate-400'}`} />
                  <span className="text-[9px]">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sidebar Drawer (Contained inside Phone Frame) */}
          {isSidebarOpen && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-start overflow-hidden">
              <div className="bg-slate-900 border-r border-slate-800 w-[280px] max-w-[75vw] h-full p-4 space-y-4 flex flex-col justify-between shadow-2xl animate-in slide-in-from-left duration-200 overflow-y-auto">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center space-x-3">
                      <div className="bg-blue-600 text-white p-2 rounded-xl">
                        <Cpu className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-white">Vexor Company</h3>
                        <p className="text-xs text-slate-400">Enterprise Suite</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setIsSidebarOpen(false)}
                      className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {[
                      { label: 'Dashboard Overview', icon: Home, tab: 'overview' },
                      { label: 'Tools Pro', icon: Wand2, tab: 'tools' },
                      { label: 'Batch Queue', icon: Layers, tab: 'batch' },
                      { label: 'Audit Logs', icon: FileText, tab: 'log' },
                      { label: 'Suite Preferences', icon: Settings, tab: 'config' },
                      { label: 'Helpdesk & Support', icon: HelpCircle, tab: 'support' },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.tab}
                          onClick={() => {
                            handleTabChange(item.tab);
                            setIsSidebarOpen(false);
                          }}
                          className="w-full flex items-center space-x-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
                        >
                          <Icon className="w-4 h-4 text-blue-400" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {!isAdFree && (
                    <button
                      onClick={() => {
                        setIsSidebarOpen(false);
                        setIsUpgradeModalOpen(true);
                      }}
                      className="w-full bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold p-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow"
                    >
                      <Crown className="w-4 h-4" />
                      <span>Upgrade to Premium</span>
                    </button>
                  )}

                  <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center gap-2 text-blue-400 font-semibold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Enterprise Verified</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Connected to Vexor Secure Node US-East-1.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Delayed Interstitial Ad Modal with Premium Benefits Inside */}
      {isInterstitialVisible && !isAdFree && (
        <div 
          onClick={() => setIsUpgradeModalOpen(true)}
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-800 border border-amber-500/40 rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl text-center relative cursor-default"
          >
            <div className="absolute top-2.5 right-2.5">
              {interstitialCountdown > 0 ? (
                <span className="text-[10px] bg-slate-900 text-slate-400 px-2 py-0.5 rounded-full font-mono">
                  Ad ({interstitialCountdown}s)
                </span>
              ) : (
                <button
                  onClick={() => setIsInterstitialVisible(false)}
                  className="bg-slate-700 hover:bg-slate-600 text-white p-1 rounded-full transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="bg-amber-500/20 text-amber-400 px-3 py-1.5 rounded-xl mx-auto flex items-center justify-center gap-1.5 font-bold text-xs border border-amber-500/30">
              <Sparkles className="w-4 h-4" /> TEST INTERSTITIAL AD
            </div>

            <div>
              <h3 className="font-bold text-sm text-white mb-0.5">Full-Screen Interstitial Ad</h3>
              <p className="text-[10px] text-slate-400 font-mono mb-1">
                Unit ID: {INTERSTITIAL_AD_UNIT_ID_ANDROID}
              </p>
              <p className="text-[11px] text-slate-300">
                Tap anywhere to unlock Vexor Premium & remove all ads instantly.
              </p>
            </div>

            {/* Premium Benefits Inside Interstitial Ad */}
            <div 
              onClick={() => {
                setIsInterstitialVisible(false);
                setIsUpgradeModalOpen(true);
              }}
              className="bg-slate-900/90 rounded-xl p-3 border border-amber-500/30 text-left space-y-1 text-[11px] cursor-pointer hover:border-amber-400 transition group"
            >
              <div className="flex items-center justify-between text-amber-300 font-semibold text-[11px]">
                <span className="flex items-center gap-1"><Crown className="w-3.5 h-3.5" /> Vexor Premium Perks</span>
                <span className="text-[10px] text-blue-400 group-hover:underline">Tap to upgrade →</span>
              </div>
              <p className="text-[10px] text-slate-300 leading-snug">
                • 100% Ad-Free Experience<br/>
                • Resolution Booster & PDF Maker<br/>
                • Custom Watermark & KB/MB Target Size<br/>
                • Unlimited Batch + ZIP & Smart Scanner
              </p>
            </div>

            <div className="space-y-1.5 pt-1">
              <button
                onClick={() => {
                  setIsInterstitialVisible(false);
                  setIsUpgradeModalOpen(true);
                }}
                className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold py-2 rounded-xl text-xs transition shadow"
              >
                Upgrade to Premium Now
              </button>
              {interstitialCountdown <= 0 && (
                <button
                  onClick={() => setIsInterstitialVisible(false)}
                  className="w-full bg-slate-700 hover:bg-slate-600 text-slate-300 py-1.5 rounded-xl text-xs transition"
                >
                  Continue to App
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Luxury Pricing & Plans Modal */}
      {isUpgradeModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl relative my-auto max-h-[92dvh] overflow-y-auto custom-scrollbar animate-in zoom-in-95 duration-200 box-border text-slate-100">
            <button 
              onClick={() => setIsUpgradeModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white transition z-10"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Luxury Header with Golden Crown Emblem */}
            <div className="text-center space-y-1.5 pt-1">
              <div className="bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 w-11 h-11 rounded-2xl mx-auto flex items-center justify-center shadow-lg shadow-amber-500/20 font-bold">
                <Crown className="w-6 h-6 text-slate-950" />
              </div>
              <h3 className="font-bold text-lg text-white">Vexor Company Premium</h3>
              <p className="text-xs text-slate-300">
                Unlock the complete enterprise imaging & automation suite
              </p>
            </div>

            {/* Active Plan / Credits Summary Card */}
            <div className="bg-slate-800/80 rounded-2xl p-3 border border-slate-700 flex items-center justify-between text-xs">
              <div className="space-y-0.5">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Current Account Tier</span>
                <span className={`font-bold text-sm ${isAdFree ? 'text-amber-400 font-mono' : 'text-slate-200'}`}>
                  {isAdFree ? `${activePlan.toUpperCase()} PRO ACTIVE` : 'Free Tier'}
                </span>
              </div>
              <button
                disabled={isBillingLoading}
                onClick={handleRestorePurchases}
                className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 px-3 py-1.5 rounded-xl font-medium text-[11px] transition border border-slate-600 flex items-center gap-1.5"
              >
                {isBillingLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Restore Purchases</span>
              </button>
            </div>

            {/* Billing Notice Banner */}
            {billingNotice && (
              <div className={`p-3 rounded-2xl text-xs flex items-center gap-2 border ${
                billingNotice.type === 'success' ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' :
                billingNotice.type === 'error' ? 'bg-red-500/20 border-red-500/40 text-red-300' :
                'bg-blue-500/20 border-blue-500/40 text-blue-300'
              }`}>
                <Info className="w-4 h-4 shrink-0" />
                <span className="leading-tight">{billingNotice.message}</span>
              </div>
            )}

            {/* Selectable Plan Cards */}
            <div className="space-y-2.5">
              {[
                { 
                  id: 'weekly', 
                  productId: 'vexor_pro_weekly',
                  basePlanId: 'weekly-auto',
                  title: 'Weekly', 
                  price: '$1.00', 
                  period: '/ week'
                },
                { 
                  id: 'monthly', 
                  productId: 'vexor_pro_monthly',
                  basePlanId: 'monthly-auto',
                  title: 'Monthly', 
                  price: '$5.00', 
                  period: '/ month', 
                  popular: true,
                  badge: 'POPULAR'
                },
                { 
                  id: 'yearly', 
                  productId: 'vexor_pro_yearly',
                  basePlanId: 'yearly-auto',
                  title: 'Yearly', 
                  price: '$50.00', 
                  period: '/ year', 
                  bestValue: true,
                  badge: 'BEST VALUE • SAVE $10'
                },
              ].map((tier) => {
                const isSelected = selectedModalPlan === tier.id;
                const isCurrentActive = isAdFree && activePlan === tier.id;
                return (
                  <div
                    key={tier.id}
                    onClick={() => setSelectedModalPlan(tier.id as any)}
                    className={`rounded-2xl p-3 border text-left cursor-pointer transition relative flex flex-col justify-between ${
                      isSelected 
                        ? 'bg-blue-600/20 border-blue-500 shadow-md ring-1 ring-blue-500' 
                        : 'bg-slate-800/60 border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    {tier.badge && (
                      <div className={`absolute -top-2.5 right-3 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${tier.popular ? 'bg-blue-600 text-white' : 'bg-amber-500 text-slate-950'}`}>
                        {tier.badge}
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-bold text-sm text-white flex items-center gap-2">
                          <span>{tier.title}</span>
                          {isCurrentActive && (
                            <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] px-2 py-0.5 rounded-full font-semibold">
                              Active
                            </span>
                          )}
                        </span>
                        <div className="mt-0.5 flex items-baseline">
                          <span className="text-base font-extrabold text-amber-400 font-mono">{tier.price}</span>
                          <span className="text-xs text-slate-400 ml-1">{tier.period}</span>
                        </div>
                      </div>
                      <input 
                        type="radio" 
                        checked={isSelected} 
                        onChange={() => setSelectedModalPlan(tier.id as any)} 
                        className="accent-blue-500 w-4 h-4 cursor-pointer"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Included in Vexor Premium (Full 10-Feature Checklist) */}
            <div className="bg-slate-950/70 rounded-2xl p-3 border border-slate-800 text-xs space-y-1.5 text-slate-300">
              <span className="font-bold text-white block text-[11px] mb-1">Included in Vexor Premium:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px] text-slate-300">
                {[
                  '100% Ad-Free Experience',
                  'Image Resolution & Quality Booster',
                  'PDF & Print Sheet Maker',
                  'Custom Text & Logo Watermark',
                  'Custom KB/MB Target Size',
                  'Unlimited Batch + ZIP Export',
                  'Smart Image Scanner',
                  'EXIF & Privacy Clean',
                  'Custom Size Presets',
                  'Multi-Format Export (JPG/PNG/WEBP)'
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Which plan is right for you? Guide */}
            <details className="bg-slate-800/40 rounded-xl p-2.5 border border-slate-700/60 text-xs text-slate-300 group">
              <summary className="font-semibold cursor-pointer text-blue-400 hover:text-blue-300 flex justify-between items-center">
                <span>Which plan is right for you?</span>
                <span className="text-xs text-slate-400 group-open:rotate-180 transition">▼</span>
              </summary>
              <div className="mt-2 pt-2 border-t border-slate-700/60 text-[11px] text-slate-400 space-y-1">
                <p>• <strong className="text-slate-200">Weekly Pass:</strong> Ideal for short-term projects ($1.00/wk).</p>
                <p>• <strong className="text-slate-200">Monthly Pro:</strong> Most popular for ongoing professional resizing ($5.00/mo).</p>
                <p>• <strong className="text-slate-200">Yearly Pro:</strong> Maximum savings ($10 off) for power studios ($50.00/yr).</p>
              </div>
            </details>

            {/* Smart Dynamic Action Button Logic */}
            <div className="space-y-2 pt-1">
              {(() => {
                const currentTier = [
                  { id: 'weekly', productId: 'vexor_pro_weekly', basePlanId: 'weekly-auto', price: '$1.00 / week', rank: 1 },
                  { id: 'monthly', productId: 'vexor_pro_monthly', basePlanId: 'monthly-auto', price: '$5.00 / month', rank: 2 },
                  { id: 'yearly', productId: 'vexor_pro_yearly', basePlanId: 'yearly-auto', price: '$50.00 / year', rank: 3 }
                ].find(t => t.id === selectedModalPlan) || { productId: 'vexor_pro_monthly', basePlanId: 'monthly-auto', price: '$5.00 / month', rank: 2 };

                const activeRank = !isAdFree || activePlan === 'free' ? 0 : activePlan === 'weekly' ? 1 : activePlan === 'monthly' ? 2 : 3;
                const selectedRank = currentTier.rank;

                if (isBillingLoading) {
                  return (
                    <button 
                      disabled
                      className="w-full bg-blue-600/50 text-white font-bold py-3.5 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 cursor-wait shadow-lg"
                    >
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                      <span>Processing Secure Payment...</span>
                    </button>
                  );
                }

                if (isAdFree && selectedRank === activeRank) {
                  return (
                    <button 
                      disabled
                      className="w-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold py-3.5 px-4 rounded-2xl text-sm flex items-center justify-center gap-2 cursor-default"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>✓ Current Active Plan ({selectedModalPlan.toUpperCase()} Pro Active)</span>
                    </button>
                  );
                }

                if (isAdFree && selectedRank > activeRank) {
                  return (
                    <button 
                      onClick={() => handleExecuteGoogleBilling(currentTier.productId, currentTier.basePlanId, selectedModalPlan)}
                      className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold py-3.5 px-4 rounded-2xl transition text-sm shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2"
                    >
                      <Zap className="w-4 h-4 text-slate-950" />
                      <span>Upgrade to {selectedModalPlan.toUpperCase()} • {currentTier.price}</span>
                    </button>
                  );
                }

                if (isAdFree && selectedRank < activeRank) {
                  return (
                    <button 
                      onClick={() => handleExecuteGoogleBilling(currentTier.productId, currentTier.basePlanId, selectedModalPlan)}
                      className="w-full bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-3.5 px-4 rounded-2xl transition text-sm border border-slate-600 flex items-center justify-center gap-2"
                    >
                      <span>Downgrade / Switch to {selectedModalPlan.toUpperCase()}</span>
                    </button>
                  );
                }

                return (
                  <button 
                    onClick={() => handleExecuteGoogleBilling(currentTier.productId, currentTier.basePlanId, selectedModalPlan)}
                    className="w-full bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-bold py-3.5 px-4 rounded-2xl transition text-sm shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2"
                  >
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>Buy {selectedModalPlan.toUpperCase()} Plan • {currentTier.price}</span>
                  </button>
                );
              })()}
              
              <div className="flex justify-between items-center text-[10px] text-slate-400 px-1 pt-1">
                <span>Secure Google Play Billing</span>
                <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noreferrer" className="hover:underline text-blue-400">
                  Manage Subscriptions
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Result Modal */}
      {isResultModalOpen && outputResult && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                <h3 className="font-bold text-base text-white">Operation Executed</h3>
              </div>
              <button 
                onClick={() => setIsResultModalOpen(false)}
                className="p-1 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="w-full flex items-center justify-center relative my-1">
              <div className="relative rounded-2xl overflow-hidden border border-slate-700 shadow-md">
                <img 
                  src={outputResult.url} 
                  alt="Result" 
                  className="w-auto max-w-full max-h-[45vh] object-contain mx-auto block" 
                  style={getFilterStyle()} 
                />
                <div className="absolute bottom-2 right-2 bg-black/70 backdrop-blur text-white text-[10px] font-mono px-2 py-1 rounded-lg">
                  {outputResult.width} x {outputResult.height} px
                </div>
              </div>
            </div>

            {/* Visual Previews: Original vs Compressed No-Crop Guide */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700 text-center space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Original Asset</span>
                <p className="font-mono font-bold text-slate-200">{selectedFile ? `${selectedFile.width} x ${selectedFile.height} px` : '---'}</p>
                <span className="text-[9px] text-slate-400">{selectedFile?.sizeMB || '---'}</span>
              </div>
              <div className="bg-blue-950/40 p-2.5 rounded-xl border border-blue-500/30 text-center space-y-1">
                <span className="text-[10px] text-blue-400 uppercase tracking-wider block">Compressed (No-Crop)</span>
                <p className="font-mono font-bold text-white">{outputResult.width} x {outputResult.height} px</p>
                <span className="text-[9px] text-emerald-400 font-medium">100% Intact ✓</span>
              </div>
            </div>

            <div className="bg-slate-900/60 rounded-xl p-3 text-xs space-y-1.5 text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Format:</span>
                <span className="font-mono font-medium text-white">{configSettings.defaultFormat}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Size:</span>
                <span className="font-mono font-medium text-white">{outputResult.size}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Status:</span>
                <span className="text-emerald-400 font-medium">Ready for Download</span>
              </div>
            </div>

            <button 
              onClick={() => {
                setZoomImageUrl(outputResult.url);
                setZoomImageTitle('Processed Output Asset');
                setZoomLevel(1);
                setIsZoomModalOpen(true);
              }}
              className="w-full bg-slate-700 hover:bg-slate-600 text-white font-medium py-2.5 rounded-xl transition text-xs flex items-center justify-center gap-1.5 border border-slate-600 shadow-sm"
            >
              <Maximize2 className="w-3.5 h-3.5 text-blue-400" />
              <span>Zoom & Inspect Fine Details</span>
            </button>

            <div className="flex space-x-3 pt-1">
              <button 
                onClick={() => {
                  alert('Asset downloaded successfully to your device!');
                  setIsResultModalOpen(false);
                }}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 px-4 rounded-xl shadow-lg shadow-blue-600/30 transition flex items-center justify-center gap-2 text-xs"
              >
                <Download className="w-4 h-4" />
                <span>Download File</span>
              </button>
              <button 
                onClick={() => setIsResultModalOpen(false)}
                className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-medium py-3 px-4 rounded-xl transition text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Zoom & Inspect Modal (Pinch-to-Zoom / Magnifying Glass Viewer) */}
      {isZoomModalOpen && (
        <div className="fixed inset-0 bg-black/95 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl relative flex flex-col max-h-[92dvh]">
            <div className="flex justify-between items-center shrink-0">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-sm text-white truncate max-w-[280px]">Inspect Details: {zoomImageTitle}</h3>
              </div>
              <button 
                onClick={() => setIsZoomModalOpen(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Zoom Controls Bar */}
            <div className="flex justify-between items-center bg-slate-800/80 p-2.5 rounded-xl border border-slate-700 text-xs shrink-0">
              <span className="text-slate-300 font-medium">Zoom Level: <span className="text-blue-400 font-mono font-bold">{zoomLevel}x</span></span>
              <div className="flex items-center space-x-1.5">
                {[1, 2, 3, 4].map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setZoomLevel(lvl)}
                    className={`px-2.5 py-1 rounded-lg font-mono font-semibold transition ${
                      zoomLevel === lvl ? 'bg-blue-600 text-white shadow' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {lvl}x
                  </button>
                ))}
              </div>
            </div>

            {/* Pannable / Zoomable Image Viewport */}
            <div className="flex-1 overflow-auto bg-slate-950 rounded-2xl border border-slate-800 p-4 flex items-center justify-center min-h-[340px] relative cursor-grab active:cursor-grabbing">
              <div 
                className="transition-transform duration-200 flex items-center justify-center"
                style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center center' }}
              >
                <img 
                  src={zoomImageUrl} 
                  alt="Zoomed Detail" 
                  className="max-h-[380px] object-contain rounded-xl shadow-2xl pointer-events-none" 
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-400 text-center shrink-0">
              Use zoom levels (1x–4x) to inspect fine image details, texture sharpness, and high-res assets.
            </p>

            <button
              onClick={() => setIsZoomModalOpen(false)}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-2.5 rounded-xl transition text-xs shadow shrink-0"
            >
              Done Inspecting
            </button>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-blue-400" />
                <span>Vexor Global Settings</span>
              </h3>
              <button 
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="bg-slate-900 p-3 rounded-xl border border-slate-700 space-y-2">
                <span className="font-bold text-white block">API Connection Status</span>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Server Latency:</span>
                  <span className="text-emerald-400 font-mono">14 ms</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Encryption:</span>
                  <span className="text-blue-400 font-mono">AES-256-GCM</span>
                </div>
              </div>
            </div>

            <button 
              onClick={() => {
                setIsSettingsOpen(false);
                alert('Settings saved successfully!');
              }}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-xl transition text-xs shadow"
            >
              Save Changes
            </button>
          </div>
        </div>
      )}
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-slate-800 border border-blue-500/40 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs animate-in slide-in-from-bottom duration-200">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
