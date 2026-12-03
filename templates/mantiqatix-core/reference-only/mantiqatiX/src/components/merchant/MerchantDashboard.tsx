import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { FunctionalGroupId, Product, ProductVariant } from '../../types';
import {
  MAX_PRODUCTS_PER_BUSINESS,
  getSectorDefaultCover,
  getSectorDefaultLogo,
  getSectorDefaultProductImage,
  getSectorImageGallery,
} from '../../utils/rules';
import { AutomatedBillingPaymobPanel } from '../common/AutomatedBillingPaymobPanel';
import { ProductionPhasesControlPanel } from '../common/ProductionPhasesControlPanel';
import { EnterpriseBusinessToolsSuite } from '../enterprise/EnterpriseBusinessToolsSuite';
import { MerchantGrowthEngineModal } from '../enterprise/MerchantGrowthEngineModal';
import { MerchantAnalyticsCharts } from './MerchantAnalyticsCharts';
import { MerchantCatalogManager } from './MerchantCatalogManager';
import { calculateFlexibleOrderCommission } from '../../utils/liveOrderFulfillmentEngine';
import {
  Package,
  Plus,
  Image as ImageIcon,
  Edit,
  Trash2,
  Save,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Phone,
  Layers,
  Tag,
  AlertCircle,
  Briefcase,
  Store,
  Upload,
  MapPin,
  BellRing,
  Ban,
  MessageCircle,
  Calendar,
  UtensilsCrossed,
  ShoppingBag,
  CalendarCheck2,
  HeartPulse,
  Wrench,
  ChevronRight,
  ShieldAlert,
  QrCode,
  Coins,
  Wallet,
  TrendingUp,
  DollarSign,
  Volume2,
  VolumeX,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { QRCodeModal } from '../common/QRCodeModal';

const ICONS_MAP: Record<string, React.ReactNode> = {
  dining: <UtensilsCrossed className="w-5 h-5 text-amber-500" />,
  retail: <ShoppingBag className="w-5 h-5 text-blue-500" />,
  services: <CalendarCheck2 className="w-5 h-5 text-purple-500" />,
  healthcare: <HeartPulse className="w-5 h-5 text-emerald-500" />,
  crafts_maintenance: <Wrench className="w-5 h-5 text-orange-500" />,
};

export const MerchantDashboard: React.FC = () => {
  const {
    currentBusiness,
    updateBusiness,
    businessProducts,
    addProduct,
    updateProduct,
    toggleProductAvailability,
    deleteProduct,
    bulkAddDemoProducts,
    importCatalogProducts,
    exportCatalogProducts,
    renameCatalogCategory,
    bulkUpdateCatalogAvailability,
    bulkUpdateCatalogPrices,
    duplicateCatalogProduct,
    adminSettings,
    categories,
    functionalGroups,
    setCurrentView,
    salesRecords,
    addSaleRecord,
    openMerchantHubModal,
    openAIAutonomousModal,
    isSoundAlertEnabled,
    toggleSoundAlert,
    playNotificationSound,
  } = useApp();

  const [activeTab, setActiveTab] = useState<
    | 'analytics'
    | 'products'
    | 'branding'
    | 'profile'
    | 'functional_engine'
    | 'financial'
    | 'qr'
    | 'custom_links'
    | 'enterprise_suite'
  >('analytics');
  const [customLinkLbl, setCustomLinkLbl] = useState('');
  const [customLinkVal, setCustomLinkVal] = useState('');
  const [customLinkType, setCustomLinkType] = useState<'link' | 'phone' | 'whatsapp'>('link');

  const handleAddCustomLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBusiness || !customLinkLbl.trim() || !customLinkVal.trim()) return;
    const existing = currentBusiness.customLinks || [];
    const updated = [...existing, { label: customLinkLbl, url: customLinkVal, type: customLinkType }];
    updateBusiness({
      ...currentBusiness,
      customLinks: updated,
    });
    setCustomLinkLbl('');
    setCustomLinkVal('');
  };

  const handleRemoveCustomLink = (index: number) => {
    if (!currentBusiness) return;
    const existing = currentBusiness.customLinks || [];
    const updated = existing.filter((_, i) => i !== index);
    updateBusiness({
      ...currentBusiness,
      customLinks: updated,
    });
  };
  const [financialFilter, setFinancialFilter] = useState<'all' | 'product' | 'service'>('all');
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [saleItemName, setSaleItemName] = useState('');
  const [saleItemType, setSaleItemType] = useState<'product' | 'service'>('product');
  const [saleQuantity, setSaleQuantity] = useState(1);
  const [saleUnitPrice, setSaleUnitPrice] = useState(100);
  const [saleCustomerName, setSaleCustomerName] = useState('');
  const [saleCustomerPhone, setSaleCustomerPhone] = useState('');
  const [saleFormError, setSaleFormError] = useState('');

  const handleManualSaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaleFormError('');
    if (!saleItemName.trim()) {
      setSaleFormError('يرجى إدخال اسم الصنف أو الخدمة المباعة.');
      return;
    }
    const totalAmount = saleQuantity * saleUnitPrice;
    const commCalc = currentBusiness
      ? calculateFlexibleOrderCommission(currentBusiness, [{ unitPrice: saleUnitPrice, quantity: saleQuantity }])
      : { totalCommissionEgp: 0 };
    const platformCommission = commCalc.totalCommissionEgp;
    const netRevenue = Math.max(0, totalAmount - platformCommission);

    if (currentBusiness) {
      addSaleRecord({
        businessId: currentBusiness.id,
        itemType: saleItemType,
        itemName: saleItemName,
        quantity: saleQuantity,
        unitPrice: saleUnitPrice,
        totalAmount,
        platformCommission,
        netRevenue,
        customerName: saleCustomerName || 'عميل مباشر',
        customerPhone: saleCustomerPhone || '01000000000',
        status: 'completed',
      });
    }

    setIsSaleModalOpen(false);
    setSaleItemName('');
    setSaleQuantity(1);
    setSaleUnitPrice(100);
    setSaleCustomerName('');
    setSaleCustomerPhone('');
  };
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isGrowthEngineOpen, setIsGrowthEngineOpen] = useState(false);

  // Business Profile & Branding state
  const [bizName, setBizName] = useState(currentBusiness?.name || '');
  const [bizBio, setBizBio] = useState(currentBusiness?.bio || '');
  const [bizCategory, setBizCategory] = useState(currentBusiness?.category || '');
  const [bizFunctionalGroup, setBizFunctionalGroup] = useState<FunctionalGroupId>(
    currentBusiness?.functionalGroupId || 'dining'
  );
  const [bizLogoUrl, setBizLogoUrl] = useState(currentBusiness?.logoUrl || '');
  const [bizCoverUrl, setBizCoverUrl] = useState(currentBusiness?.coverUrl || '');
  const [bizOwnerWhatsApp, setBizOwnerWhatsApp] = useState(currentBusiness?.ownerWhatsApp || '');
  const [bizAddress, setBizAddress] = useState(currentBusiness?.address || '');
  const [bizGov, setBizGov] = useState(currentBusiness?.governorate || 'الدقهلية');
  const [bizMarkaz, setBizMarkaz] = useState(currentBusiness?.markaz || 'المنصورة');
  const [bizVillage, setBizVillage] = useState(currentBusiness?.village || 'حي الجامعة');
  const [bizWorkingHours, setBizWorkingHours] = useState(currentBusiness?.workingHours || '');
  const [bizGoogleMapsUrl, setBizGoogleMapsUrl] = useState(currentBusiness?.googleMapsUrl || '');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // New / Edit Product Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formType, setFormType] = useState<'product' | 'service'>('product');
  const [formPrice, setFormPrice] = useState<number>(50);
  const [formComparePrice, setFormComparePrice] = useState<string>('');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formUnit, setFormUnit] = useState('قطعة');
  const [formSku, setFormSku] = useState('');
  const [formStockQty, setFormStockQty] = useState<string>('');
  const [formPrepTime, setFormPrepTime] = useState('');
  const [formIsFeatured, setFormIsFeatured] = useState(false);
  const [formVariants, setFormVariants] = useState<ProductVariant[]>([]);
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [newVariantDelta, setNewVariantDelta] = useState('0');
  const [formError, setFormError] = useState('');

  if (!currentBusiness) {
    return <div className="p-8 text-center text-slate-500">يرجى اختيار نشاط أولاً.</div>;
  }

  const businessSales = salesRecords.filter((s) => s.businessId === currentBusiness.id);
  const totalSalesAmount = businessSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const totalCommissions = businessSales.reduce((acc, s) => acc + s.platformCommission, 0);
  const netRevenueAmount = businessSales.reduce((acc, s) => acc + s.netRevenue, 0);
  const productSalesCount = businessSales.filter((s) => s.itemType === 'product').length;
  const serviceSalesCount = businessSales.filter((s) => s.itemType === 'service').length;

  const creditLimit = 5000;
  const usedCredit = totalCommissions;
  const remainingCredit = Math.max(0, creditLimit - usedCredit);
  const creditPercent = Math.min(100, Math.round((usedCredit / creditLimit) * 100));

  const filteredSales = businessSales.filter((s) => {
    if (financialFilter === 'all') return true;
    return s.itemType === financialFilter;
  });

  const productsCount = businessProducts.length;
  const maxLimit = currentBusiness.maxProductsLimit || MAX_PRODUCTS_PER_BUSINESS;
  const remainingQuota = Math.max(0, maxLimit - productsCount);
  const quotaPercent = Math.min(100, Math.round((productsCount / maxLimit) * 100));

  const currentGroupInfo = functionalGroups.find(
    (g) => g.id === (currentBusiness.functionalGroupId || bizFunctionalGroup)
  );

  const handleCategoryChange = (catName: string) => {
    setBizCategory(catName);
    const matched = categories.find((c) => c.name === catName);
    if (matched) {
      setBizFunctionalGroup(matched.functionalGroupId);
    }
  };

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedCategory = categories.find((c) => c.name === bizCategory);
    const categoryId = matchedCategory?.id;

    updateBusiness({
      ...currentBusiness,
      name: bizName,
      bio: bizBio,
      category: bizCategory,
      categoryId,
      functionalGroupId: bizFunctionalGroup,
      logoUrl: bizLogoUrl,
      coverUrl: bizCoverUrl,
      ownerWhatsApp: bizOwnerWhatsApp,
      address: bizAddress,
      governorate: bizGov,
      markaz: bizMarkaz,
      village: bizVillage,
      googleMapsUrl: bizGoogleMapsUrl,
      workingHours: bizWorkingHours,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setFormName('');
    setFormCategory(businessProducts[0]?.category || 'عام');
    setFormType('product');
    setFormPrice(50);
    setFormComparePrice('');
    setFormDescription('');
    setFormImageUrl(getSectorDefaultProductImage(currentBusiness.functionalGroupId));
    setFormUnit('قطعة');
    setFormSku('');
    setFormStockQty('');
    setFormPrepTime('');
    setFormIsFeatured(false);
    setFormVariants([]);
    setNewVariantLabel('');
    setNewVariantDelta('0');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setFormName(p.name);
    setFormCategory(p.category);
    setFormType(p.type);
    setFormPrice(p.price);
    setFormComparePrice(p.comparePrice ? String(p.comparePrice) : '');
    setFormDescription(p.description);
    setFormImageUrl(p.imageUrl);
    setFormUnit(p.unit || (p.type === 'service' ? 'جلسة' : 'قطعة'));
    setFormSku(p.sku || '');
    setFormStockQty(
      p.stockQuantity !== null && p.stockQuantity !== undefined ? String(p.stockQuantity) : ''
    );
    setFormPrepTime(p.preparationTime || '');
    setFormIsFeatured(Boolean(p.isFeatured));
    setFormVariants(Array.isArray(p.variants) ? p.variants : []);
    setNewVariantLabel('');
    setNewVariantDelta('0');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formName.trim()) {
      setFormError('يرجى إدخال اسم المنتج أو الخدمة.');
      return;
    }
    if (formPrice < 0) {
      setFormError('يرجى تحديد سعر صالح بالجنيه المصري.');
      return;
    }

    const comparePriceVal = formComparePrice ? parseFloat(formComparePrice) : undefined;
    const stockVal =
      formStockQty.trim() === ''
        ? null
        : Math.max(0, Math.floor(Number(formStockQty) || 0));
    const resolvedFallbackImg = getSectorDefaultProductImage(currentBusiness.functionalGroupId);

    if (editingProduct) {
      updateProduct({
        ...editingProduct,
        name: formName.trim(),
        category: formCategory.trim() || 'عام',
        type: formType,
        price: formPrice,
        comparePrice: comparePriceVal,
        description: formDescription.trim(),
        imageUrl: formImageUrl.trim() || resolvedFallbackImg,
        unit: formUnit.trim() || undefined,
        sku: formSku.trim() || undefined,
        stockQuantity: stockVal,
        preparationTime: formPrepTime.trim() || undefined,
        isFeatured: formIsFeatured,
        variants: formVariants.length > 0 ? formVariants : undefined,
      });
      setIsModalOpen(false);
    } else {
      const res = addProduct({
        businessId: currentBusiness.id,
        name: formName.trim(),
        category: formCategory.trim() || 'عام',
        type: formType,
        price: formPrice,
        comparePrice: comparePriceVal,
        description: formDescription.trim(),
        imageUrl: formImageUrl.trim() || resolvedFallbackImg,
        isAvailable: true,
        unit: formUnit.trim() || undefined,
        sku: formSku.trim() || undefined,
        stockQuantity: stockVal,
        preparationTime: formPrepTime.trim() || undefined,
        isFeatured: formIsFeatured,
        variants: formVariants.length > 0 ? formVariants : undefined,
      });

      if (res.success) {
        setIsModalOpen(false);
      } else {
        setFormError(res.message || 'تعذر إضافة المنتج.');
      }
    }
  };

  const isFrozen = currentBusiness.isFrozen || (currentBusiness.overdueDaysCount && currentBusiness.overdueDaysCount > 5);

  return (
    <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-6">
      {/* Page Freeze Warning Banner */}
      {isFrozen && (
        <div className="bg-rose-600 text-white p-4 sm:p-5 rounded-3xl shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/10 rounded-2xl">
              <Ban className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base">
                صفحة الكتالوج مجمدة مؤقتاً لعدم سداد المستحقات
              </h3>
              <p className="text-xs text-rose-100 mt-0.5">
                انقضت مهلة الـ 5 أيام للسداد الدوري. تم تجميد صفحة نشاطك مؤقتاً ولن تتمكن من تلقي طلبات جديدة لحين قيام الإدارة بتأكيد السداد.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold bg-white text-rose-700 px-4 py-2 rounded-xl flex-shrink-0">
            تواصل مع إدارة MantiqatiX
          </span>
        </div>
      )}

      {/* Header with Title and Quick Quota indicator */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              لوحة تحكم صاحب النشاط
            </span>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
              النشاط: {currentBusiness.name}
            </span>
            {currentGroupInfo && (
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${currentGroupInfo.badgeColor}`}>
                {currentGroupInfo.shortName}
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            إدارة منتجات وكتالوج نشاطك
          </h2>
          <p className="text-slate-500 text-xs sm:text-sm mt-1">
            جميع الأسعار بالجنيه المصري (ج.م) • سعة الكتالوج حتى 150 منتج/خدمة • متصل بواتسابك مباشرة
          </p>

          <button
            type="button"
            onClick={() => setIsGrowthEngineOpen(true)}
            className="mt-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs py-2 px-3.5 rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-slate-950" />
            <span>👑 حاسبة النمو ومستهدف الـ 100,000 ج.م</span>
          </button>
        </div>

        {/* 150 Quota Widget */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:min-w-[280px]">
          <div className="flex items-center justify-between text-xs font-black text-slate-700 mb-2">
            <span>حد المنتجات المستهلك:</span>
            <span className="text-emerald-700">
              {productsCount} من {maxLimit}
            </span>
          </div>

          <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                quotaPercent >= 90
                  ? 'bg-rose-500'
                  : quotaPercent >= 75
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
              }`}
              style={{ width: `${quotaPercent}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 font-medium">
            <span>المتبقي للإضافة: {remainingQuota} صنف</span>
            <span>{quotaPercent}% مستخدم</span>
          </div>
        </div>
      </div>

      {/* Operational Indispensable Quick Access Suite */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-850 to-indigo-950 rounded-3xl p-5 sm:p-6 border border-slate-800 shadow-xl text-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base text-white">
                منظومة الأدوات التشغيلية الحصرية لصاحب النشاط (أرباحك، عملاؤك، توريداتك)
              </h3>
              <p className="text-xs text-slate-400">
                أدوات فورية تجعل إدارة نشاطك أسهل، تحمي أرباحك، وتستعيد عملاءك الراكدين تلقائياً
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sound Alerts Setting Toggle */}
            <button
              type="button"
              data-testid="merchant-dashboard-sound-toggle-btn"
              onClick={toggleSoundAlert}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer shadow-sm ${
                isSoundAlertEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
            >
              {isSoundAlertEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-white animate-pulse" />
                  <span>تنبيهات الصوت: مفعلة 🔊</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-white" />
                  <span>تنبيهات الصوت: معطلة 🔇</span>
                </>
              )}
            </button>


            {/* Quick Recharts Analytics Shortcut */}
            <button
              type="button"
              data-testid="merchant-quick-analytics-banner-btn"
              onClick={() => setActiveTab('analytics')}
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all shadow-sm flex items-center gap-1.5"
              title="عرض الرسوم البيانية التفاعلية وإحصائيات الزيارات وتفاعل العملاء"
            >
              <TrendingUp className="w-3.5 h-3.5 text-white" />
              <span>رسوم الأداء والزيارات 📊</span>
            </button>

            <span className="text-[11px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1 rounded-full">
              مفعلة مجاناً • 0% عمولة
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Card 1: Daily Profit & Cash Ledger */}
          <button
            type="button"
            data-testid="merchant-quick-daily-ledger-btn"
            onClick={() => openMerchantHubModal('daily_ledger')}
            className="group p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-emerald-500/50 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <Coins className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">دفتر الكاشير والأرباح</div>
              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                حساب الأرباح والخزينة وتقرير الواتساب اليومي
              </p>
            </div>
            <div className="text-[10px] font-bold text-emerald-400 mt-2 flex items-center gap-1">
              <span>فتح الدفتر</span>
              <span>←</span>
            </div>
          </button>

          {/* Card 2: Customer Loyalty & Retention */}
          <button
            type="button"
            data-testid="merchant-quick-retention-btn"
            onClick={() => openMerchantHubModal('customer_retention')}
            className="group p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-blue-500/50 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">ولاء العملاء والراكدين</div>
              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                تنبيهات انقطاع 14+ يوم ومحفظة الكاش باك
              </p>
            </div>
            <div className="text-[10px] font-bold text-blue-400 mt-2 flex items-center gap-1">
              <span>تنشيط العملاء</span>
              <span>←</span>
            </div>
          </button>

          {/* Card 3: Printable Table QR Stand */}
          <button
            type="button"
            data-testid="merchant-quick-qr-stand-btn"
            onClick={() => openMerchantHubModal('qr_stand')}
            className="group p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-purple-500/50 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <QrCode className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">ستاند QR للطاولات</div>
              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                تصميم A4/A5 جاهز للطباعة برقم الطاولة
              </p>
            </div>
            <div className="text-[10px] font-bold text-purple-400 mt-2 flex items-center gap-1">
              <span>توليد وطباعة</span>
              <span>←</span>
            </div>
          </button>

          {/* Card 4: AI 24/7 Auto Closer */}
          <button
            type="button"
            data-testid="merchant-quick-ai-closer-btn"
            onClick={() => openMerchantHubModal('ai_closer')}
            className="group p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-amber-500/50 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <MessageCircle className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">الرد الآلي 24/7</div>
              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                إغلاق الطلبات ليلاً وإرسال إنستاباي
              </p>
            </div>
            <div className="text-[10px] font-bold text-amber-400 mt-2 flex items-center gap-1">
              <span>إدارة الرد الذكي</span>
              <span>←</span>
            </div>
          </button>

          {/* Card 5: B2B Wholesale Supplies */}
          <button
            type="button"
            data-testid="merchant-quick-b2b-btn"
            onClick={() => openMerchantHubModal('b2b_supplies')}
            className="group p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 hover:border-teal-500/50 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">شبكة أسعار الجملة B2B</div>
              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">
                توفير 18%-26% في التغليف والمواد الخام
              </p>
            </div>
            <div className="text-[10px] font-bold text-teal-400 mt-2 flex items-center gap-1">
              <span>عروض الجملة</span>
              <span>←</span>
            </div>
          </button>

          {/* Card 6: AI Autopilot & Meta Pixel */}
          <button
            type="button"
            data-testid="merchant-quick-ai-pixel-btn"
            onClick={() => openAIAutonomousModal('autopilot')}
            className="group p-3.5 rounded-2xl bg-gradient-to-br from-indigo-900/60 to-purple-900/60 hover:from-indigo-800 hover:to-purple-800 border border-indigo-500/40 text-right transition-all cursor-pointer shadow-sm flex flex-col justify-between"
          >
            <div>
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="font-black text-xs text-white">AI و Meta Pixel</div>
              <p className="text-[10px] text-indigo-200/80 mt-0.5 line-clamp-2">
                Pixel 1482950394857210 وتقارير ROAS
              </p>
            </div>
            <div className="text-[10px] font-bold text-indigo-300 mt-2 flex items-center gap-1">
              <span>تحليلات وإعلانات</span>
              <span>←</span>
            </div>
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          data-testid="merchant-tab-analytics-btn"
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-400'
              : 'bg-emerald-500/10 text-emerald-800 border border-emerald-500/30 hover:bg-emerald-600 hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          <span>إحصائيات الزيارات وتفاعل المنتجات (Recharts) 📊</span>
        </button>

        <button
          onClick={() => setActiveTab('products')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'products'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>قائمة المنتجات والخدمات ({productsCount})</span>
        </button>

        <button
          onClick={() => setActiveTab('branding')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'branding'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>تخصيص الغلاف والشعار (Cover & Logo)</span>
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'profile'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Phone className="w-4 h-4" />
          <span>بيانات النشاط وعنوان القرية / المركز</span>
        </button>

        <button
          onClick={() => setActiveTab('functional_engine')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'functional_engine'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>التصنيف الوظيفي ومسار التطوير</span>
          {currentGroupInfo && (
            <span className="text-[10px] bg-emerald-700 text-white px-2 py-0.5 rounded-full font-bold">
              {currentGroupInfo.shortName}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('financial')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'financial'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Coins className="w-4 h-4" />
          <span>الإدارة المالية والتقارير والباقات (0% عمولات)</span>
        </button>

        <button
          onClick={() => setActiveTab('qr')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'qr'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>QR كود النشاط الدائم</span>
        </button>

        <button
          onClick={() => setActiveTab('custom_links')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'custom_links'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ExternalLink className="w-4 h-4" />
          <span>أزرار الروابط والواتساب والأرقام</span>
        </button>

        <button
          onClick={() => setActiveTab('enterprise_suite')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'enterprise_suite'
              ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30 ring-2 ring-amber-400'
              : 'bg-amber-400/10 text-amber-600 border border-amber-400/40 hover:bg-amber-400 hover:text-slate-950'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>حزمة الأوتوماشن والتطوير الشاملة (6 أنظمة متقدمة)</span>
        </button>
      </div>

      {/* Tab 0: Interactive Recharts Analytics & Visits Hub */}
      {activeTab === 'analytics' && (
        <MerchantAnalyticsCharts
          business={currentBusiness}
          products={businessProducts}
          salesRecords={salesRecords}
          onOpenStorefront={() => setCurrentView('public_storefront')}
        />
      )}

      {/* Enterprise Suite Tab Render */}
      {activeTab === 'enterprise_suite' && (
        <EnterpriseBusinessToolsSuite business={currentBusiness} />
      )}

      {/* Tab 1: Production Catalog Management Suite */}
      {activeTab === 'products' && (
        <MerchantCatalogManager
          business={currentBusiness}
          products={businessProducts}
          maxLimit={maxLimit}
          currency={adminSettings.currency}
          onOpenAddModal={openAddModal}
          onOpenEditModal={openEditModal}
          onDeleteProduct={deleteProduct}
          onToggleAvailability={(id) => toggleProductAvailability(id)}
          onDuplicateProduct={duplicateCatalogProduct}
          onBulkAddDemo={bulkAddDemoProducts}
          onImportCsv={importCatalogProducts}
          onExportCatalog={exportCatalogProducts}
          onRenameCategory={renameCatalogCategory}
          onBulkAvailability={bulkUpdateCatalogAvailability}
          onBulkPrice={bulkUpdateCatalogPrices}
        />
      )}

      {/* Tab 2: Branding (Cover & Logo) */}
      {activeTab === 'branding' && (
        <form onSubmit={handleSaveBusiness} className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <div>
              <h3 className="text-lg font-black text-slate-900 mb-1">
                تخصيص غلاف وشعار النشاط التجاري على MantiqatiX
              </h3>
              <p className="text-xs text-slate-500">
                يظهر الغلاف والشعار في أعلى صفحة الكتالوج التعريفية لمنح الزوار انطباعاً رسمياً واحترافياً.
              </p>
            </div>

            {/* Live Preview */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
              <div className="relative h-44 sm:h-52 bg-slate-700">
                <img
                  src={bizCoverUrl}
                  alt="معاينة الغلاف"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <div className="absolute top-3 right-3 bg-black/60 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                  معاينة مباشرة للغلاف
                </div>
              </div>
              <div className="p-4 relative -mt-10 flex items-center gap-4">
                <img
                  src={bizLogoUrl}
                  alt="شعار النشاط"
                  className="w-20 h-20 rounded-2xl ring-4 ring-white object-cover bg-white shadow-md"
                />
                <div className="pt-8">
                  <h4 className="font-extrabold text-base text-slate-900">{bizName}</h4>
                  <p className="text-xs text-slate-500">{bizCategory}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-800">
                    رابط صورة الغلاف (Cover Banner URL)
                  </label>
                  <button
                    type="button"
                    onClick={() => setBizCoverUrl(getSectorDefaultCover(currentBusiness.functionalGroupId))}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    استعادة الغلاف الافتراضي للقطاع
                  </button>
                </div>
                <input
                  type="url"
                  required
                  value={bizCoverUrl}
                  onChange={(e) => setBizCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-800">
                    رابط صورة الشعار (Logo URL)
                  </label>
                  <button
                    type="button"
                    onClick={() => setBizLogoUrl(getSectorDefaultLogo(currentBusiness.functionalGroupId))}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    استعادة الشعار الافتراضي للقطاع
                  </button>
                </div>
                <input
                  type="url"
                  required
                  value={bizLogoUrl}
                  onChange={(e) => setBizLogoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Sector Preset Image Picker for Logo & Cover */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800">
                  مكتبة الصور الافتراضية المعتمدة لقطاع ({currentGroupInfo?.shortName || 'النشاط'}):
                </span>
                <span className="text-[11px] text-slate-500">اضغط على أي صورة لتعيينها فوراً كغلاف أو شعار</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {getSectorImageGallery(currentBusiness.functionalGroupId).map((img) => (
                  <div
                    key={img.id}
                    className="bg-white rounded-xl border border-slate-200 p-1.5 flex flex-col justify-between gap-1.5"
                  >
                    <img
                      src={img.url}
                      alt={img.label}
                      className="w-full h-16 object-cover rounded-lg bg-slate-100"
                    />
                    <span className="text-[10px] font-bold text-slate-700 truncate">{img.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBizCoverUrl(img.url)}
                        className="flex-1 text-[10px] font-black bg-emerald-50 hover:bg-emerald-100 text-emerald-800 py-1 rounded-md cursor-pointer"
                      >
                        كغلاف
                      </button>
                      <button
                        type="button"
                        onClick={() => setBizLogoUrl(img.url)}
                        className="flex-1 text-[10px] font-black bg-slate-100 hover:bg-slate-200 text-slate-800 py-1 rounded-md cursor-pointer"
                      >
                        كشعار
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 flex items-center justify-end gap-3">
              {saveSuccess && (
                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  تم حفظ هوية النشاط بنجاح!
                </span>
              )}
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-6 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ هوية النشاط</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 3: Profile & Egyptian Administrative Location */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveBusiness} className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <div>
              <h3 className="text-lg font-black text-slate-900 mb-1">
                بيانات النشاط التجاري وتحديد الموقع في مصر
              </h3>
              <p className="text-xs text-slate-500">
                تحديد مكان النشاط بدقة (قرية أو مركز أو محافظة) ورقم الواتساب الخاص باستقبال طلبات الكتالوج.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  اسم النشاط التجاري
                </label>
                <input
                  type="text"
                  required
                  value={bizName}
                  onChange={(e) => setBizName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  رقم واتساب صاحب النشاط (لاستقبال الطلبات) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={bizOwnerWhatsApp}
                    onChange={(e) => setBizOwnerWhatsApp(e.target.value)}
                    placeholder="+201012345678"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-3 py-2.5 text-xs text-slate-900 text-right font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Category & Associated Functional Group */}
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  التصنيف التجاري للنشاط
                </label>
                <select
                  value={bizCategory}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  التصنيف الوظيفي (Functional Group) المخصص لنشاطك
                </label>
                <select
                  value={bizFunctionalGroup}
                  onChange={(e) => setBizFunctionalGroup(e.target.value as FunctionalGroupId)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden cursor-pointer"
                >
                  {functionalGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.englishName})
                    </option>
                  ))}
                </select>
              </div>

              {/* Egyptian Location Administrative Breakdown */}
              <div className="md:col-span-2 p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="block text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  <span>تحديد مكان النشاط وعنوانه (قرية أو مركز أو محافظة في مصر):</span>
                </span>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">المحافظة</label>
                    <input
                      type="text"
                      required
                      value={bizGov}
                      onChange={(e) => setBizGov(e.target.value)}
                      placeholder="مثال: الدقهلية أو القاهرة أو الجيزة"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">المركز / القسم</label>
                    <input
                      type="text"
                      required
                      value={bizMarkaz}
                      onChange={(e) => setBizMarkaz(e.target.value)}
                      placeholder="مثال: المنصورة أو طنطا أو المعادي"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">القرية / الحي / البلدة</label>
                    <input
                      type="text"
                      required
                      value={bizVillage}
                      onChange={(e) => setBizVillage(e.target.value)}
                      placeholder="مثال: حي الجامعة أو ميت علي أو دجلة"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-semibold focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">العنوان التفصيلي / الشارع والمعلم الرئيسي</label>
                  <input
                    type="text"
                    value={bizAddress}
                    onChange={(e) => setBizAddress(e.target.value)}
                    placeholder="شارع المشاية السفلية، بجوار حديقة شجرة الدر"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200/60">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    رابط موقع النشاط على خرائط جوجل (Google Maps URL)
                  </label>
                  <input
                    type="url"
                    value={bizGoogleMapsUrl}
                    onChange={(e) => setBizGoogleMapsUrl(e.target.value)}
                    placeholder="https://maps.app.goo.gl/..."
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 font-medium focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  ساعات وأيام العمل
                </label>
                <input
                  type="text"
                  value={bizWorkingHours}
                  onChange={(e) => setBizWorkingHours(e.target.value)}
                  placeholder="يومياً من 9 صباحاً حتى 11 مساءً"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-black text-slate-800 mb-1.5">
                  نبذة تعريفية عن النشاط
                </label>
                <textarea
                  rows={3}
                  value={bizBio}
                  onChange={(e) => setBizBio(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-hidden resize-none"
                />
              </div>
            </div>

            <div className="pt-4 flex items-center justify-end gap-3">
              {saveSuccess && (
                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  تم الحفظ بنجاح!
                </span>
              )}
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-6 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ التعديلات</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 4: Functional Engine & Future Roadmap */}
      {activeTab === 'functional_engine' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  MantiqatiX Modular Engine
                </span>
                <span className="text-xs text-slate-400">نظام التصنيف الوظيفي القابل للتطوير المستقبلي</span>
              </div>
              <h3 className="text-xl font-black text-slate-900">
                محرك التطوير الوظيفي لنشاط: {currentBusiness.name}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                تم تصنيف نشاطك ضمن: <strong>{currentGroupInfo?.name}</strong> لتمكين الميزات التخصصية تلقائياً.
              </p>
            </div>

            {currentGroupInfo && (
              <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="p-3 bg-white rounded-xl shadow-xs">
                  {ICONS_MAP[currentGroupInfo.id]}
                </div>
                <div>
                  <h4 className="font-black text-xs text-slate-900">{currentGroupInfo.name}</h4>
                  <p className="text-[11px] text-slate-500">{currentGroupInfo.englishName}</p>
                </div>
              </div>
            )}
          </div>

          {/* Group Description and tailored capabilities */}
          <div className="bg-slate-50/80 p-5 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-black text-slate-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>نبذة عن التصنيف الوظيفي وكيف يخدم نشاطك:</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              {currentGroupInfo?.description}
            </p>
          </div>

          {/* Roadmap of Specialized Modules for this Functional Group */}
          <div>
            <h4 className="text-xs font-black text-slate-900 mb-3">
              الميزات التخصصية المتاحة ومسار التطوير لهذا القطاع:
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {currentGroupInfo?.futureFeatures.map((feat, idx) => (
                <div
                  key={idx}
                  className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold text-slate-400">خاصية #{idx + 1}</span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          feat.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : feat.status === 'in_development'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {feat.status === 'active'
                          ? 'مفعّلة بالمنصة'
                          : feat.status === 'in_development'
                          ? 'قيد التطوير'
                          : 'مجدولة قريباً'}
                      </span>
                    </div>
                    <h5 className="font-extrabold text-xs text-slate-900 mb-1">{feat.title}</h5>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{feat.description}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-emerald-700 font-bold">
                    <span>MantiqatiX Modular</span>
                    <ChevronRight className="w-3 h-3 rotate-180" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Financial Management & Sales Reports */}
      {activeTab === 'financial' && (
        <div className="space-y-6">
          {/* Top Banner / Explanatory Note */}
          <div className="bg-emerald-900 text-white p-6 rounded-3xl shadow-md flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2">
              <span className="text-xs font-bold bg-emerald-800 text-emerald-200 px-3 py-1 rounded-full border border-emerald-700">
                النظام المالي ونظام الباقات والاشتراك الشهري (بدون عمولات بيعية 0%)
              </span>
              <h3 className="text-xl sm:text-2xl font-black">
                إدارة مبيعات المنتجات والخدمات والاشتراك الشهري الثابت
              </h3>
              <p className="text-xs text-emerald-100 max-w-2xl leading-relaxed">
                التعاملات المادية بين العميل وصاحب النشاط تتم مباشرة 100% لصالح نشاطك. الاشتراك في المنصة يعتمد على الباقات أو الاشتراك الشهري الثابت فقط دون أي عمولات بيعية نهائياً (0% عمولة على كافة الطلبات والمبيعات).
              </p>
            </div>
            <button
              onClick={() => setIsSaleModalOpen(true)}
              className="bg-white text-emerald-900 hover:bg-emerald-50 font-black text-xs px-5 py-3 rounded-2xl shadow-md transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل عملية بيع جديدة (منتج/خدمة)</span>
            </button>
          </div>

          {/* 4 Key Financial Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">إجمالي المبيعات</span>
                <div className="p-2.5 bg-emerald-50 rounded-2xl text-emerald-600">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900">
                {totalSalesAmount.toLocaleString()} <span className="text-xs font-normal text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {productSalesCount} منتجات • {serviceSalesCount} خدمات
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">نظام الاشتراك والعمولات</span>
                <div className="p-2.5 bg-emerald-50 rounded-2xl text-emerald-600">
                  <Coins className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl font-black text-emerald-700">
                {totalCommissions.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ج.م ({currentBusiness.adminConfiguredPricing ? 'محدد من الإدارة' : 'الافتراضي: كله صفر 0'})
                </span>
              </div>
              <div className="text-[11px] text-emerald-700 font-bold">
                {currentBusiness.adminConfiguredPricing
                  ? `القاعدة: ${currentBusiness.commissionType} • اشتراك شهري: ${currentBusiness.monthlySubscriptionFee || 0} ج.م (تخصم العمولة من محفظة النشاط)`
                  : 'الوضع الافتراضي المتبع: 0 ج.م عمولة و0 ج.م اشتراك شهري لحين تحديد الإدارة'}
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">صافي عوائد النشاط</span>
                <div className="p-2.5 bg-blue-50 rounded-2xl text-blue-600">
                  <DollarSign className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900">
                {netRevenueAmount.toLocaleString()} <span className="text-xs font-normal text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-emerald-600 font-bold">
                {totalCommissions > 0
                  ? `بعد خصم إجمالي عمولات المنصة (${totalCommissions.toLocaleString()} ج.م) من محفظة النشاط`
                  : 'كامل العائد لنشاطك (0 ج.م عمولة افتراضياً)'}
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">حد الائتمان المتاح بالباقة</span>
                <div className="p-2.5 bg-purple-50 rounded-2xl text-purple-600">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl font-black text-slate-900">
                {(currentBusiness.creditLimit || creditLimit).toLocaleString()} <span className="text-xs font-normal text-slate-500">ج.م</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>حالة الاشتراك: سارٍ وموثق</span>
                <span className="text-emerald-600 font-bold">100% متاح</span>
              </div>
            </div>
          </div>

          {/* Phase 2: Automated Monthly Subscription Billing Cycle & Live Paymob Gateway */}
          <AutomatedBillingPaymobPanel mode="merchant" />

          {/* Phases 3, 4, and 5: Real-Time SSE, WhatsApp Cloud, Media Uploads, Enterprise Security & Backups */}
          <ProductionPhasesControlPanel mode="merchant" />

          {/* Sales Records & Reports Table */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h4 className="text-base font-black text-slate-900">سجل تقارير المبيعات الفعلية (منتجات وخدمات)</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  عرض تفصيلي لجميع العمليات المسجلة لنشاطك في قاعدة البيانات (0% عمولات بيعية)
                </p>
              </div>

              {/* Filter Buttons */}
              <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
                <button
                  onClick={() => setFinancialFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    financialFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الكل ({businessSales.length})
                </button>
                <button
                  onClick={() => setFinancialFilter('product')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    financialFilter === 'product' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  المنتجات ({businessSales.filter(s => s.itemType === 'product').length})
                </button>
                <button
                  onClick={() => setFinancialFilter('service')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    financialFilter === 'service' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  الخدمات ({businessSales.filter(s => s.itemType === 'service').length})
                </button>
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                لا توجد سجلات مبيعات مطابقة لهذا الفلتر حالياً. قم بتسجيل عملية بيع جديدة لإضافتها إلى تقاريرك.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-black text-slate-400">
                      <th className="pb-3 pr-2">الصنف / الخدمة</th>
                      <th className="pb-3 px-2">النوع</th>
                      <th className="pb-3 px-2">الكمية</th>
                      <th className="pb-3 px-2">السعر</th>
                      <th className="pb-3 px-2">الإجمالي</th>
                      <th className="pb-3 px-2">العمولة البيعية</th>
                      <th className="pb-3 px-2">الصافي للنشاط (100%)</th>
                      <th className="pb-3 px-2">العميل</th>
                      <th className="pb-3 pl-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                    {filteredSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 pr-2 font-black text-slate-900">{sale.itemName}</td>
                        <td className="py-3.5 px-2">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            sale.itemType === 'product'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}>
                            {sale.itemType === 'product' ? 'منتج مادي' : 'خدمة / حجز'}
                          </span>
                        </td>
                        <td className="py-3.5 px-2">{sale.quantity}</td>
                        <td className="py-3.5 px-2">{sale.unitPrice} ج.م</td>
                        <td className="py-3.5 px-2 font-bold text-slate-900">{sale.totalAmount} ج.م</td>
                        <td className="py-3.5 px-2 text-emerald-700 font-bold">
                          {sale.platformCommission > 0 ? `${sale.platformCommission} ج.م` : '0 ج.م (0%)'}
                        </td>
                        <td className="py-3.5 px-2 text-emerald-600 font-black">
                          {(sale.netRevenue ?? sale.totalAmount - (sale.platformCommission || 0))} ج.م
                        </td>
                        <td className="py-3.5 px-2 text-slate-600">
                          <div>{sale.customerName}</div>
                          <div className="text-[10px] text-slate-400" dir="ltr">{sale.customerPhone}</div>
                        </td>
                        <td className="py-3.5 pl-2 text-[11px] text-slate-400">
                          {new Date(sale.createdAt).toLocaleDateString('ar-EG')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: QR Code Permanent */}
      {activeTab === 'qr' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  رمز الاستجابة السريعة (QR Code)
                </span>
                <span className="text-xs text-slate-400">دائم وثابت لا يتغير بتغير نطاق الموقع</span>
              </div>
              <h3 className="text-xl font-black text-slate-900">
                QR كود نشاط: {currentBusiness.name}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                استخدم هذا الرمز على مطبوعاتك، لافتات المحل، أو وسائل التواصل الاجتماعي لتمكين العملاء من الوصول الفوري لكتالوجك.
              </p>
            </div>

            <button
              onClick={() => setIsQrModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-5 py-3 rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-2 cursor-pointer transition-all"
            >
              <QrCode className="w-4 h-4" />
              <span>عرض و طباعة الكود بالكامل</span>
            </button>
          </div>

          <div className="flex flex-col items-center justify-center p-8 bg-slate-50 rounded-2xl border border-slate-200 text-center space-y-4">
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(
                  typeof window !== 'undefined' ? window.location.origin + '/?store=' + (currentBusiness.slug || currentBusiness.id) : 'https://mantiqatix.com/?store=' + currentBusiness.id
                )}`}
                alt={`QR Code for ${currentBusiness.name}`}
                className="w-56 h-56 object-contain mx-auto rounded-xl"
              />
            </div>
            <p className="text-xs text-slate-600 max-w-md">
              هذا الرمز مشفر برابط مستقر وثابت لصفحة نشاطك. حتى لو تم تغيير اسم النطاق (Domain) الخاص بمنصة MantiqatiX مستقبلاً، سيظل هذا الرمز يعمل بكفاءة تامة.
            </p>
          </div>
        </div>
      )}

      {/* Tab: Custom Links, Numbers & WhatsApp Additions */}
      {activeTab === 'custom_links' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
          <div>
            <h3 className="text-xl font-black text-slate-900 mb-1">
              إدارة أزرار الروابط والأرقام وواتساب الإضافية
            </h3>
            <p className="text-xs text-slate-500">
              أضف أي روابط خارجية (موقعك، فيسبوك، انستجرام)، أو أرقام هواتف إضافية، أو أرقام واتساب أخرى. سيتم إنشاء أزرار منسقة وتفاعلية لها تلقائياً في صفحة نشاطك بالمنصة!
            </p>
          </div>

          <form onSubmit={handleAddCustomLinkSubmit} className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>إضافة زر جديد (رابط، رقم واتساب، أو رقم هاتف):</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">عنوان الزر (Label)</label>
                <input
                  type="text"
                  required
                  value={customLinkLbl}
                  onChange={(e) => setCustomLinkLbl(e.target.value)}
                  placeholder="مثال: صفحة فيسبوك الرسمية"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">نوع العنصر</label>
                <select
                  value={customLinkType}
                  onChange={(e) => setCustomLinkType(e.target.value as any)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-hidden cursor-pointer"
                >
                  <option value="link">رابط إلكتروني (URL)</option>
                  <option value="whatsapp">رقم واتساب (WhatsApp)</option>
                  <option value="phone">رقم اتصال هاتفي (Phone)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">الرابط أو الرقم</label>
                <input
                  type="text"
                  required
                  value={customLinkVal}
                  onChange={(e) => setCustomLinkVal(e.target.value)}
                  placeholder={customLinkType === 'whatsapp' ? '201012345678' : 'https://...'}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الزر للنشاط</span>
              </button>
            </div>
          </form>

          {/* List of current custom links */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-slate-800">الأزرار الإضافية الحالية في صفحتك:</h4>
            {(!currentBusiness.customLinks || currentBusiness.customLinks.length === 0) ? (
              <div className="text-center py-8 text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 text-xs">
                لا توجد أزرار إضافية مضافة حالياً. استخدم النموذج بالأعلى لإضافة أي روابط أو أرقام أو واتساب.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentBusiness.customLinks.map((link, idx) => (
                  <div key={idx} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2.5 bg-white rounded-xl shadow-xs text-emerald-600 flex-shrink-0">
                        {link.type === 'whatsapp' ? <MessageCircle className="w-4 h-4" /> : link.type === 'phone' ? <Phone className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <h5 className="font-extrabold text-xs text-slate-900 truncate">{link.label}</h5>
                        <p className="text-[11px] text-slate-400 truncate" dir="ltr">{link.url}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveCustomLink(idx)}
                      className="text-slate-400 hover:text-rose-600 p-2 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                      title="حذف الزر"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          data-testid="merchant-product-modal"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-slate-100 relative">
            <h3 className="text-lg font-black text-slate-900 mb-1">
              {editingProduct ? 'تعديل صنف في الكتالوج' : 'إضافة منتج أو خدمة جديدة'}
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              السعر بالجنيه المصري (ج.م) • يتم إدراجه في الكتالوج وإتاحته لطلبات الواتساب فوراً.
            </p>

            {formError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleProductSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1">
                  الاسم <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: فلات وايت أرتيزان أو شال حرير طبيعي"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">النوع</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as 'product' | 'service')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  >
                    <option value="product">منتج مادي</option>
                    <option value="service">خدمة / حجز</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    التصنيف الداخلي
                  </label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="مثال: قهوة ساخنة أو فساتين"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    السعر الحالي بالجنيه المصري (ج.م) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    السعر قبل الخصم (اختياري ج.م)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={formComparePrice}
                    onChange={(e) => setFormComparePrice(e.target.value)}
                    placeholder="مثال: 65"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    الوحدة
                  </label>
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="قطعة / كوب / جلسة"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    كود الصنف (SKU)
                  </label>
                  <input
                    type="text"
                    value={formSku}
                    onChange={(e) => setFormSku(e.target.value)}
                    placeholder="مثال: PROD-101"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    المخزون (فارغ = مفتوح)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={formStockQty}
                    onChange={(e) => setFormStockQty(e.target.value)}
                    placeholder="غير محدود"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 tabular-nums focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">
                    مدة التجهيز / التسليم (اختياري)
                  </label>
                  <input
                    type="text"
                    value={formPrepTime}
                    onChange={(e) => setFormPrepTime(e.target.value)}
                    placeholder="مثال: 20 دقيقة أو نفس اليوم"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>

                <label className="flex items-center gap-2 pt-5 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsFeatured}
                    onChange={(e) => setFormIsFeatured(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>تمييز الصنف في أعلى الكتالوج (الأكثر طلباً)</span>
                </label>
              </div>

              {/* Variants Builder */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="text-xs font-black text-slate-800">
                  خيارات وأحجام إضافية (اختياري)
                </div>
                {formVariants.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {formVariants.map((v) => (
                      <span
                        key={v.id}
                        className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-800 tabular-nums"
                      >
                        <span>{v.label}</span>
                        <span className="text-emerald-700">
                          ({v.priceDelta >= 0 ? `+${v.priceDelta}` : v.priceDelta} ج.م)
                        </span>
                        <button
                          type="button"
                          aria-label={`حذف خيار ${v.label}`}
                          onClick={() =>
                            setFormVariants((prev) => prev.filter((item) => item.id !== v.id))
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newVariantLabel}
                    onChange={(e) => setNewVariantLabel(e.target.value)}
                    placeholder="اسم الخيار (مثال: حجم عائلي)"
                    className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <input
                    type="number"
                    value={newVariantDelta}
                    onChange={(e) => setNewVariantDelta(e.target.value)}
                    placeholder="فارق السعر"
                    className="w-24 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const lbl = newVariantLabel.trim();
                      if (!lbl) return;
                      const delta = Number(newVariantDelta) || 0;
                      setFormVariants((prev) => [
                        ...prev,
                        { id: `var_${Date.now()}`, label: lbl, priceDelta: delta, isAvailable: true },
                      ]);
                      setNewVariantLabel('');
                      setNewVariantDelta('0');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    + إضافة خيار
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-black text-slate-800">
                    رابط صورة الصنف (أو اختر من الصور الافتراضية للقطاع)
                  </label>
                  <button
                    type="button"
                    onClick={() => setFormImageUrl(getSectorDefaultProductImage(currentBusiness.functionalGroupId))}
                    className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    الصورة الافتراضية للقطاع
                  </button>
                </div>
                <input
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden mb-2"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {getSectorImageGallery(currentBusiness.functionalGroupId)
                    .slice(0, 4)
                    .map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setFormImageUrl(img.url)}
                        className={`rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          formImageUrl === img.url ? 'border-emerald-600 ring-2 ring-emerald-500/20' : 'border-slate-200'
                        }`}
                        title={img.label}
                      >
                        <img src={img.url} alt={img.label} className="w-full h-11 object-cover" />
                      </button>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-800 mb-1">
                  الوصف والمواصفات
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="أدخل وصفاً تفصيلياً يوضح مكونات أو ميزات الصنف للعميل..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden resize-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  {editingProduct ? 'حفظ التعديلات' : 'إضافة للكتالوج'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Sale / Service Record Modal */}
      {isSaleModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative">
            <h3 className="text-lg font-black text-slate-900 mb-1">
              تسجيل عملية بيع جديدة (منتج أو خدمة)
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              سيتم إضافة العملية لتقارير مبيعاتك وحفظها في قاعدة البيانات بصافي 100% لنشاطك (بدون أي عمولات بيعية 0%).
            </p>

            {saleFormError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{saleFormError}</span>
              </div>
            )}

            <form onSubmit={handleManualSaleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1">
                  اسم الصنف أو الخدمة المباعة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={saleItemName}
                  onChange={(e) => setSaleItemName(e.target.value)}
                  placeholder="مثال: وجبة عائلية أو استشارة هندسية"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">نوع العملية</label>
                  <select
                    value={saleItemType}
                    onChange={(e) => setSaleItemType(e.target.value as 'product' | 'service')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  >
                    <option value="product">منتج مادي</option>
                    <option value="service">خدمة / حجز</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">الكمية / العدد</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={saleQuantity}
                    onChange={(e) => setSaleQuantity(parseInt(e.target.value) || 1)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-800 mb-1">
                  سعر الوحدة بالجنيه المصري (ج.م) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={saleUnitPrice}
                  onChange={(e) => setSaleUnitPrice(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-bold focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">اسم العميل (اختياري)</label>
                  <input
                    type="text"
                    value={saleCustomerName}
                    onChange={(e) => setSaleCustomerName(e.target.value)}
                    placeholder="مثال: محمود علي"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1">رقم هاتف العميل</label>
                  <input
                    type="text"
                    value={saleCustomerPhone}
                    onChange={(e) => setSaleCustomerPhone(e.target.value)}
                    placeholder="01012345678"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSaleModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  حفظ وتسجيل المبيعات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QRCodeModal
        business={currentBusiness}
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
      />

      {isGrowthEngineOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md p-4 sm:p-6 overflow-y-auto flex items-center justify-center animate-in fade-in duration-200">
          <div className="max-w-4xl w-full my-auto">
            <MerchantGrowthEngineModal
              business={currentBusiness}
              onClose={() => setIsGrowthEngineOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
