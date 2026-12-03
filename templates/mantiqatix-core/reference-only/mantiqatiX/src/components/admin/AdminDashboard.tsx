import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ActivityCategory, Business, FreeAdminGrantRecord, FunctionalGroupId, PaymobChannel, PaymobConfig, Subscriber, SubscriptionPlanTier } from '../../types';
import { DEFAULT_PAYMOB_CONFIG } from '../../data/seedData';
import { AdminTargetLeadsNotifier } from './AdminTargetLeadsNotifier';
import { AdminQuickActionModal } from './AdminQuickActionModal';
import {
  ShieldCheck,
  UserPlus,
  Mail,
  Phone,
  Building2,
  ExternalLink,
  CheckCircle2,
  Clock,
  Settings,
  Plus,
  Trash2,
  Copy,
  Check,
  Sparkles,
  Layers,
  Store,
  Users,
  KeyRound,
  Edit,
  Eye,
  EyeOff,
  Share2,
  Lock,
  Download,
  Upload,
  Database,
  RefreshCw,
  FileJson,
  AlertTriangle,
  BadgeAlert,
  Coins,
  Calendar,
  MapPin,
  CheckCheck,
  Ban,
  Bell,
  BellRing,
  UtensilsCrossed,
  ShoppingBag,
  CalendarCheck2,
  HeartPulse,
  Wrench,
  Filter,
  ArrowRight,
  FolderPlus,
  CreditCard,
  Smartphone,
  QrCode,
  Activity,
  Cpu,
  Server,
  Gauge,
  FileText,
  CheckCircle,
  Crown,
  Bot,
  BarChart3,
} from 'lucide-react';
import {
  calculateBusinessCommission,
  formatEgyptianLocation,
  evaluatePaymentFreezeStatus,
  DEFAULT_COMMISSION_PER_ORDER,
  OVERDUE_GRACE_PERIOD_DAYS,
  DEFAULT_PAYMOB_FEE_PERCENTAGE,
  DEFAULT_PAYMOB_FEE_FIXED,
  calculatePaymobFee,
} from '../../utils/rules';

const ICONS_MAP: Record<string, React.ReactNode> = {
  dining: <UtensilsCrossed className="w-4 h-4 text-amber-500" />,
  retail: <ShoppingBag className="w-4 h-4 text-blue-500" />,
  services: <CalendarCheck2 className="w-4 h-4 text-purple-500" />,
  healthcare: <HeartPulse className="w-4 h-4 text-emerald-500" />,
  crafts_maintenance: <Wrench className="w-4 h-4 text-orange-500" />,
};

export const AdminDashboard: React.FC = () => {
  const {
    subscribers,
    businesses,
    products,
    adminSettings,
    categories,
    functionalGroups,
    addCategory,
    deleteCategory,
    addSubscriber,
    updateSubscriber,
    deleteSubscriber,
    sendGmailInvite,
    getSubscriberCredentialsText,
    updateAdminSettings,
    setSelectedBusinessId,
    setCurrentView,
    addBusiness,
    updateBusiness,
    getStorePublicLink,
    downloadBackupFile,
    exportBackupJSON,
    importBackupJSON,
    resetToDefaultData,
    confirmAdminPayment,
    toggleBusinessFreeze,
    updateBusinessCommissionRate,
    updateBusinessLocation,
    updateBusinessPaymobConfig,
    updateBusinessVerification,
    telemetryMetrics,
    runLoadTest,
    isLoadTesting,
    lastLoadTestResult,
    freeAdminGrantLogs,
    grantFreeAdminSubscription,
    openAIAutonomousModal,
    deferredCommissionConfig,
    metaPixelConfig,
    metaPixelEvents,
  } = useApp();

  const [quickActionCommissionBiz, setQuickActionCommissionBiz] = useState<Business | null>(null);

  const [activeAdminTab, setActiveAdminTab] = useState<
    | 'commission_rules'
    | 'billing'
    | 'taxonomy'
    | 'businesses'
    | 'subscribers'
    | 'settings'
    | 'backup'
    | 'hyperscale_telemetry'
    | 'verification_queue'
    | 'ai_studio'
    | 'free_grants_log'
  >('hyperscale_telemetry');

  // Bulk commission & subscription rule modal and selection state
  const [isBulkCommissionModalOpen, setIsBulkCommissionModalOpen] = useState(false);
  const [selectedBizIdsForBulk, setSelectedBizIdsForBulk] = useState<string[]>([]);
  const [bulkCommissionType, setBulkCommissionType] = useState<
    'subscription_only' | 'fixed_per_order' | 'fixed_per_item' | 'percentage_per_order' | 'percentage_per_item' | 'all_combined'
  >('subscription_only');
  const [bulkCommissionFixedOrder, setBulkCommissionFixedOrder] = useState<number>(0);
  const [bulkCommissionFixedItem, setBulkCommissionFixedItem] = useState<number>(0);
  const [bulkCommissionPercentageOrder, setBulkCommissionPercentageOrder] = useState<number>(0);
  const [bulkCommissionPercentageItem, setBulkCommissionPercentageItem] = useState<number>(0);
  const [bulkMonthlySubFee, setBulkMonthlySubFee] = useState<number>(0);
  const [commissionSearchQuery, setCommissionSearchQuery] = useState('');
  const [commissionGovFilter, setCommissionGovFilter] = useState('all');
  const [commissionGroupFilter, setCommissionGroupFilter] = useState('all');
  const [commissionPricingFilter, setCommissionPricingFilter] = useState<'all' | 'zero_default' | 'admin_configured'>('all');
  const [commissionToastMsg, setCommissionToastMsg] = useState<string | null>(null);

  // Free Admin Grant Modal State
  const [isGrantModalOpen, setIsGrantModalOpen] = useState(false);
  const [grantTargetBizId, setGrantTargetBizId] = useState(businesses[0]?.id || '');
  const [grantTier, setGrantTier] = useState<SubscriptionPlanTier>('advanced');
  const [grantReason, setGrantReason] = useState('منحة افتتاحية استثنائية لدعم النشاط (خصم 100%)');
  const [grantAdminName, setGrantAdminName] = useState('الإدارة العامة (MantiqatiX)');
  const [grantToastMsg, setGrantToastMsg] = useState('');

  // Load testing & verification states
  const [selectedLoadTestVUs, setSelectedLoadTestVUs] = useState<number>(10000);
  const [verificationFilter, setVerificationFilter] = useState<string>('all');
  const [auditNotesMap, setAuditNotesMap] = useState<Record<string, string>>({});
  const [activeDocPreview, setActiveDocPreview] = useState<string | null>(null);

  // Backup & Restore State
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [backupPasteText, setBackupPasteText] = useState('');
  const [isCopiedBackupJson, setIsCopiedBackupJson] = useState(false);
  const [showBackupPreview, setShowBackupPreview] = useState(false);

  // Supabase Live Status & Sync
  const [supabaseStatus, setSupabaseStatus] = useState<{
    configured: boolean;
    supabaseUrlProvided: boolean;
    projectHost: string;
    hasServiceRoleKey: boolean;
    hasAnonKey: boolean;
    availableTables: string[];
    migrationScriptPath: string;
    instructionAr: string;
  } | null>(null);
  const [isCheckingSupabase, setIsCheckingSupabase] = useState(false);
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);
  const [supabaseSyncMessage, setSupabaseSyncMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const fetchSupabaseLiveStatus = async () => {
    setIsCheckingSupabase(true);
    setSupabaseSyncMessage(null);
    try {
      const res = await fetch('/api/supabase/status');
      const data = await res.json();
      setSupabaseStatus(data);
    } catch {
      setSupabaseStatus(null);
    } finally {
      setIsCheckingSupabase(false);
    }
  };

  const handleSyncToSupabase = async () => {
    setIsSyncingSupabase(true);
    setSupabaseSyncMessage(null);
    try {
      const res = await fetch('/api/supabase/sync', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setSupabaseSyncMessage({
          type: 'success',
          text: data.message || 'تمت مزامنة الجداول بنجاح مع Supabase!',
        });
      } else {
        setSupabaseSyncMessage({
          type: 'error',
          text: data.error || data.instructionAr || 'فشلت المزامنة مع Supabase.',
        });
      }
    } catch (err: any) {
      setSupabaseSyncMessage({
        type: 'error',
        text: 'حدث خطأ في الاتصال بالخادم: ' + (err?.message || ''),
      });
    } finally {
      setIsSyncingSupabase(false);
    }
  };

  // AI Studio Settings & Sandbox States
  const [aiApiKeyInput, setAiApiKeyInput] = useState(adminSettings.aiStudioApiKey || '');
  const [aiEnableImageGen, setAiEnableImageGen] = useState(adminSettings.aiDevelopmentOptions?.enableImageGeneration ?? true);
  const [aiEnableAssistant, setAiEnableAssistant] = useState(adminSettings.aiDevelopmentOptions?.enableSmartAssistant ?? true);
  const [aiEnableAutoDesc, setAiEnableAutoDesc] = useState(adminSettings.aiDevelopmentOptions?.enableAutoDescriptions ?? true);
  const [aiModelAlias, setAiModelAlias] = useState(adminSettings.aiDevelopmentOptions?.modelAlias || 'gemini-3.8-flash');

  const [aiSandboxPrompt, setAiSandboxPrompt] = useState('');
  const [aiSandboxTaskType, setAiSandboxTaskType] = useState('إضافة ميزة برمجية وتوليد كود');
  const [aiSandboxLoading, setAiSandboxLoading] = useState(false);
  const [aiSandboxResult, setAiSandboxResult] = useState<string | null>(null);

  const handleRunAiAssistantSandbox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiSandboxPrompt.trim()) return;
    setAiSandboxLoading(true);
    setAiSandboxResult(null);
    try {
      const res = await fetch('/api/ai-studio-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiSandboxPrompt, taskType: aiSandboxTaskType }),
      });
      const data = await res.json();
      if (data.success) {
        setAiSandboxResult(data.result);
      } else {
        setAiSandboxResult('خطأ في توليد الرد الذكي: ' + (data.error || 'غير معروف'));
      }
    } catch (err: any) {
      setAiSandboxResult('خطأ في الاتصال بالخادم: ' + err.message);
    } finally {
      setAiSandboxLoading(false);
    }
  };

  // Subscriber Modal
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [subName, setSubName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subUsername, setSubUsername] = useState('');
  const [subPassword, setSubPassword] = useState('');
  const [subAuthMethod, setSubAuthMethod] = useState<'direct_password' | 'gmail_invite'>('direct_password');
  const [subPhone, setSubPhone] = useState('');
  const [subBizId, setSubBizId] = useState(businesses[0]?.id || '');
  const [subNotes, setSubNotes] = useState('');

  // Password visibility map
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});

  // Credentials copied popup/feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [createdCredentialsCard, setCreatedCredentialsCard] = useState<{
    name: string;
    username: string;
    pass: string;
    bizName: string;
    text: string;
  } | null>(null);

  // Business Modal
  const [isBizModalOpen, setIsBizModalOpen] = useState(false);
  const [newBizName, setNewBizName] = useState('');
  const [newBizCategory, setNewBizCategory] = useState(categories[0]?.name || 'مطاعم ومقاهي');
  const [newBizFunctionalGroup, setNewBizFunctionalGroup] = useState<FunctionalGroupId>('dining');
  const [newBizOwnerWhatsApp, setNewBizOwnerWhatsApp] = useState('');
  const [newBizBio, setNewBizBio] = useState('');
  // Egyptian Location Fields
  const [newBizGov, setNewBizGov] = useState('الدقهلية');
  const [newBizMarkaz, setNewBizMarkaz] = useState('المنصورة');
  const [newBizVillage, setNewBizVillage] = useState('حي الجامعة');
  const [newBizAddress, setNewBizAddress] = useState('شارع المشاية السفلية');
  // Billing & Commission Fields (Admin Only)
  const [newBizDueDay, setNewBizDueDay] = useState(1);
  const [newBizCommission, setNewBizCommission] = useState(0.01);

  // New Category Creation state
  const [isNewCatModalOpen, setIsNewCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<FunctionalGroupId>('dining');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Billing tab filters & feedback
  const [billingGovFilter, setBillingGovFilter] = useState('all');
  const [billingStatusFilter, setBillingStatusFilter] = useState('all');
  const [billingActionMsg, setBillingActionMsg] = useState<string | null>(null);

  // Taxonomy tab filter
  const [taxonomyGroupFilter, setTaxonomyGroupFilter] = useState<string>('all');
  const [isTargetLeadsOpen, setIsTargetLeadsOpen] = useState(false);

  // Admin WhatsApp & Password Settings
  const [adminPhone, setAdminPhone] = useState(adminSettings.adminWhatsApp);
  const [adminPassInput, setAdminPassInput] = useState(adminSettings.adminPassword || 'admin');
  const [platformCommissionInput, setPlatformCommissionInput] = useState(
    adminSettings.defaultCommissionPerOrder || 0.01
  );

  // Paymob Administration & Configuration Per Business
  const [selectedPaymobBiz, setSelectedPaymobBiz] = useState<Business | null>(null);
  const [paymobEnabled, setPaymobEnabled] = useState(true);
  const [paymobFeeType, setPaymobFeeType] = useState<'percentage' | 'fixed' | 'percentage_plus_fixed'>('percentage_plus_fixed');
  const [paymobFeePercentage, setPaymobFeePercentage] = useState(DEFAULT_PAYMOB_FEE_PERCENTAGE);
  const [paymobFeeFixed, setPaymobFeeFixed] = useState(DEFAULT_PAYMOB_FEE_FIXED);
  const [paymobAcceptedChannels, setPaymobAcceptedChannels] = useState<PaymobChannel[]>(['card', 'wallet', 'kiosk']);
  const [paymobMerchantApiKey, setPaymobMerchantApiKey] = useState('');
  const [paymobIntegrationIdCard, setPaymobIntegrationIdCard] = useState('');
  const [paymobIntegrationIdWallet, setPaymobIntegrationIdWallet] = useState('');
  const [paymobNotesForCustomer, setPaymobNotesForCustomer] = useState('');
  const [paymobSaveSuccess, setPaymobSaveSuccess] = useState(false);

  // New Business Paymob initial configuration
  const [newBizPaymobEnabled, setNewBizPaymobEnabled] = useState(true);
  const [newBizPaymobFeePercentage, setNewBizPaymobFeePercentage] = useState(2.75);
  const [newBizPaymobFeeFixed, setNewBizPaymobFeeFixed] = useState(3.0);

  const openPaymobSettings = (biz: Business) => {
    setSelectedPaymobBiz(biz);
    const cfg = biz.paymobConfig || DEFAULT_PAYMOB_CONFIG;
    setPaymobEnabled(cfg.enabled);
    setPaymobFeeType(cfg.feeType === 'percentage_and_fixed' ? 'percentage_plus_fixed' : (cfg.feeType || 'percentage_plus_fixed'));
    setPaymobFeePercentage(cfg.feePercentage);
    setPaymobFeeFixed(cfg.feeFixed);
    setPaymobAcceptedChannels(cfg.acceptedChannels || ['card', 'wallet', 'kiosk']);
    setPaymobMerchantApiKey(cfg.merchantApiKey || '');
    setPaymobIntegrationIdCard(cfg.integrationIdCard || '');
    setPaymobIntegrationIdWallet(cfg.integrationIdWallet || '');
    setPaymobNotesForCustomer(cfg.notesForCustomer || '');
    setPaymobSaveSuccess(false);
  };

  const handleSavePaymobConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPaymobBiz) return;

    updateBusinessPaymobConfig(selectedPaymobBiz.id, {
      enabled: paymobEnabled,
      feeType: paymobFeeType,
      feePercentage: Number(paymobFeePercentage) || 0,
      feeFixed: Number(paymobFeeFixed) || 0,
      acceptedChannels: paymobAcceptedChannels.length > 0 ? paymobAcceptedChannels : ['card'],
      merchantApiKey: paymobMerchantApiKey,
      integrationIdCard: paymobIntegrationIdCard,
      integrationIdWallet: paymobIntegrationIdWallet,
      notesForCustomer: paymobNotesForCustomer,
    });

    setPaymobSaveSuccess(true);
    setTimeout(() => {
      setPaymobSaveSuccess(false);
      setSelectedPaymobBiz(null);
    }, 1200);
  };

  // Quick stats
  const totalSubscribers = subscribers.length;
  const activeSubscribers = subscribers.filter((s) => s.status === 'active').length;
  const totalBusinesses = businesses.length;
  const totalCatalogItems = products.length;

  const generateRandomPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let pass = '';
    for (let i = 0; i < 8; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setSubPassword(pass);
  };

  const handleAddSubscriber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !subEmail.trim()) return;

    const assignedBiz = businesses.find((b) => b.id === subBizId);
    const chosenUsername = subUsername.trim() || subEmail.split('@')[0];
    const chosenPassword = subPassword.trim() || Math.random().toString(36).slice(-8);

    const created = addSubscriber({
      fullName: subName,
      email: subEmail,
      phone: subPhone,
      businessId: subBizId,
      username: chosenUsername,
      password: chosenPassword,
      authMethod: subAuthMethod,
      notes: subNotes,
    });

    const credText = getSubscriberCredentialsText(created.id);
    setCreatedCredentialsCard({
      name: subName,
      username: chosenUsername,
      pass: chosenPassword,
      bizName: assignedBiz?.name || 'نشاط جديد',
      text: credText,
    });

    // Reset form
    setSubName('');
    setSubEmail('');
    setSubUsername('');
    setSubPassword('');
    setSubPhone('');
    setSubNotes('');
    setIsSubModalOpen(false);
  };

  const handleAddBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBizName.trim()) return;

    const matchedCat = categories.find((c) => c.name === newBizCategory);
    const resolvedGroup = newBizFunctionalGroup || matchedCat?.functionalGroupId || 'dining';

    const slug = newBizName
      .trim()
      .toLowerCase()
      .replace(/[\s\W-]+/g, '-');

    const createdBizId = addBusiness({
      name: newBizName,
      slug: `${slug}-${Date.now().toString().slice(-4)}`,
      category: newBizCategory,
      categoryId: matchedCat?.id,
      functionalGroupId: resolvedGroup,
      logoUrl:
        'https://images.unsplash.com/photo-1544816155-12df9643f363?w=240&auto=format&fit=crop&q=80',
      coverUrl:
        'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1600&auto=format&fit=crop&q=80',
      bio: newBizBio || 'نشاط تجاري معتمد مسجل في منصة MantiqatiX.',
      ownerWhatsApp: newBizOwnerWhatsApp || '+201000000000',
      address: newBizAddress,
      governorate: newBizGov,
      markaz: newBizMarkaz,
      village: newBizVillage,
      workingHours: 'يومياً: 9 ص - 11 م',
      isVerified: true,
      verificationStatus: 'verified',
      maxProductsLimit: 150,
      registrationDate: new Date().toISOString().split('T')[0],
      paymentDueDay: Number(newBizDueDay) || 1,
      paymentDueDate: new Date().toISOString().split('T')[0],
      commissionPerOrder: Number(newBizCommission) || 0.01,
      totalOrdersCount: 0,
      paymentStatus: 'paid',
      overdueDaysCount: 0,
      isFrozen: false,
      lastPaymentDate: new Date().toISOString().split('T')[0],
      paymentConfirmedByAdmin: true,
      paymobConfig: {
        ...DEFAULT_PAYMOB_CONFIG,
        enabled: newBizPaymobEnabled,
        feePercentage: Number(newBizPaymobFeePercentage) || 2.75,
        feeFixed: Number(newBizPaymobFeeFixed) || 3.0,
      },
    });

    setNewBizName('');
    setNewBizBio('');
    setNewBizOwnerWhatsApp('');
    setIsBizModalOpen(false);
    setSelectedBusinessId(createdBizId);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    addCategory({
      name: newCatName.trim(),
      functionalGroupId: newCatGroup,
      description: newCatDesc.trim() || undefined,
    });

    setNewCatName('');
    setNewCatDesc('');
    setIsNewCatModalOpen(false);
  };

  const handleCopyCredentials = (subId: string) => {
    const text = getSubscriberCredentialsText(subId);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(subId);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleCopyStoreLink = (biz: any) => {
    const link = getStorePublicLink(biz);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link);
      setCopiedId(biz.id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const togglePasswordVisibility = (subId: string) => {
    setShowPasswordMap((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  return (
    <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 space-y-8">
      {/* Admin Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="bg-amber-400 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              لوحة الإدارة والتحكم الشاملة - MantiqatiX
            </span>
            <span className="text-slate-400 text-xs">
              العملة: الجنيه المصري (ج.م) • عمولة سرية 0.01 ج.م • تصنيف وظيفي للأغذية والتجزئة والخدمات
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            إدارة المشتركين، العمولات، والتصنيف الوظيفي
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
            منظومة سرية للإدارة لتحديد العمولات، تأكيد السداد الشهري، متابعة التجميد بعد مهلة 5 أيام، وتقسيم الأنشطة إلى مجموعات وظيفية مهيأة للتطوير المستمر.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setIsTargetLeadsOpen(true)}
            className="bg-rose-600 hover:bg-rose-500 text-white font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-rose-600/30 cursor-pointer animate-pulse"
            title="نظام استهداف الشركات والتنبيهات الذكية (100k System)"
          >
            <Bell className="w-4 h-4 text-white" />
            <span>🎯 استهداف الشركات المترشحة (100k System)</span>
          </button>

          <button
            onClick={() => setIsGrantModalOpen(true)}
            className="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-purple-600/30 cursor-pointer"
            title="منح باقة مجانية بواسطة الإدارة وتوثيق السجل"
          >
            <Crown className="w-4 h-4 text-amber-400" />
            <span>🎁 منح باقة مجانية (مع التوثيق)</span>
          </button>

          <button
            onClick={downloadBackupFile}
            className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-amber-400/20 cursor-pointer"
            title="تحميل نسخة احتياطية فورية لجميع البيانات"
          >
            <Download className="w-4 h-4" />
            <span>نسخ احتياطي فوري</span>
          </button>

          <button
            onClick={() => {
              setIsSubModalOpen(true);
              generateRandomPassword();
            }}
            className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>تعيين مشترك وباسورد</span>
          </button>

          <button
            onClick={() => setIsBizModalOpen(true)}
            className="bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-emerald-400" />
            <span>إضافة نشاط تجاري</span>
          </button>
        </div>
      </div>

      {/* Pop-up Card after Creating a Subscriber Directly */}
      {createdCredentialsCard && (
        <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-950 font-black text-base">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <span>تم تعيين المشترك وكلمة المرور وتفعيل حسابه مباشرة على MantiqatiX!</span>
            </div>
            <button
              onClick={() => setCreatedCredentialsCard(null)}
              className="text-xs text-slate-400 hover:text-slate-600 font-bold"
            >
              إغلاق البطاقة
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-4 rounded-2xl border border-emerald-200">
            <div>
              <span className="text-[11px] text-slate-400 font-bold block">اسم المشترك والنشاط:</span>
              <span className="text-sm font-black text-slate-900">
                {createdCredentialsCard.name} ({createdCredentialsCard.bizName})
              </span>
            </div>

            <div>
              <span className="text-[11px] text-slate-400 font-bold block">اسم المستخدم / المعرف:</span>
              <span className="text-sm font-mono font-black text-emerald-700">
                {createdCredentialsCard.username}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-slate-400 font-bold block">كلمة المرور (المحددة من الإدارة):</span>
              <span className="text-sm font-mono font-black text-slate-900 bg-amber-100 px-2 py-0.5 rounded">
                {createdCredentialsCard.pass}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-emerald-800">
              يمكنك نسخ النص الجاهز وإرساله للمشترك مباشرة عبر الواتساب أو تيليجرام دون الحاجة لأي دعوة بريدية.
            </p>
            <button
              onClick={() => {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(createdCredentialsCard.text);
                  alert('تم نسخ بيانات الدخول بالكامل إلى الحافظة!');
                }
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>نسخ رسالة الترحيب والبيانات للواتساب</span>
            </button>
          </div>
        </div>
      )}

      {/* Quick KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{functionalGroups.length}</div>
            <div className="text-xs text-slate-500 font-medium">مجموعات وظيفية مخصصة</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{totalBusinesses}</div>
            <div className="text-xs text-slate-500 font-medium">أنشطة تجارية مسجلة</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{totalSubscribers}</div>
            <div className="text-xs text-slate-500 font-medium">مشتركين نشطين</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">
              {businesses
                .reduce((acc, b) => acc + calculateBusinessCommission(b.totalOrdersCount, b.commissionPerOrder).totalCommission, 0)
                .toLocaleString('ar-EG', { minimumFractionDigits: 2 })}{' '}
              ج.م
            </div>
            <div className="text-xs text-slate-500 font-medium">إجمالي عمولات المنصة</div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto no-scrollbar">
        {/* Tab 0: Hyperscale Telemetry & Load Runner (100M Scale) */}
        <button
          onClick={() => setActiveAdminTab('hyperscale_telemetry')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'hyperscale_telemetry'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-md'
              : 'text-slate-700 hover:text-emerald-800 bg-white border border-slate-200'
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>مرصد المقاييس واختبار الأحمال (100M Hyperscale)</span>
          <span className="bg-emerald-400/20 text-emerald-300 text-[10px] font-black px-1.5 py-0.5 rounded-md">
            Live
          </span>
        </button>

        {/* Tab 0.5: 5-Tier Verification Queue */}
        <button
          onClick={() => setActiveAdminTab('verification_queue')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'verification_queue'
              ? 'bg-amber-500 text-slate-950 shadow-md font-black'
              : 'text-slate-700 hover:text-amber-800 bg-white border border-slate-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-amber-900" />
          <span>طابور تدقيق التوثيق (5-Tier)</span>
          <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-1.5 py-0.5 rounded-md">
            {businesses.filter((b) => b.verificationStatus === 'under_review' || !b.isVerified).length}
          </span>
        </button>

        {/* Tab: Commission & Subscription Rules (New & Existing Businesses) */}
        <button
          onClick={() => setActiveAdminTab('commission_rules')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'commission_rules'
              ? 'bg-amber-400 text-slate-950 shadow-md font-black border-2 border-amber-500'
              : 'text-slate-700 hover:text-amber-900 bg-amber-50/70 border border-amber-200'
          }`}
        >
          <Coins className="w-4 h-4 text-amber-600" />
          <span>شاشة قواعد العمولات والاشتراكات (الافتراضي 0)</span>
          <span className="bg-emerald-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-md">
            جديد
          </span>
        </button>

        {/* Tab 1: Billing & Secret Commissions */}
        <button
          onClick={() => setActiveAdminTab('billing')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'billing'
              ? 'bg-emerald-700 text-white shadow-md'
              : 'text-slate-700 hover:text-emerald-800 bg-white border border-slate-200'
          }`}
        >
          <Coins className="w-4 h-4 text-amber-400" />
          <span>نظام الاشتراك الشهري والسداد والتجميد</span>
          {businesses.filter((b) => b.isFrozen || b.overdueDaysCount > 0).length > 0 && (
            <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse" />
          )}
        </button>

        {/* Tab 2: Taxonomy & Functional Groups */}
        <button
          onClick={() => setActiveAdminTab('taxonomy')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'taxonomy'
              ? 'bg-indigo-700 text-white shadow-md'
              : 'text-slate-700 hover:text-indigo-800 bg-white border border-slate-200'
          }`}
        >
          <Layers className="w-4 h-4 text-indigo-400" />
          <span>التصنيف الوظيفي والأنشطة ({functionalGroups.length} قطاعات)</span>
        </button>

        {/* Tab 3: Businesses */}
        <button
          onClick={() => setActiveAdminTab('businesses')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'businesses'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>الأنشطة التجارية ({businesses.length})</span>
        </button>

        {/* Tab 4: Subscribers */}
        <button
          onClick={() => setActiveAdminTab('subscribers')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'subscribers'
              ? 'bg-emerald-600 text-white shadow-md'
              : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
          }`}
        >
          <KeyRound className="w-4 h-4 text-amber-500" />
          <span>المشتركون وكلمات المرور ({subscribers.length})</span>
        </button>

        {/* Tab 5: Settings */}
        <button
          onClick={() => setActiveAdminTab('settings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'settings'
              ? 'bg-slate-900 text-white shadow-md'
              : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>إعدادات الإدارة وواتساب الكتالوج</span>
        </button>

        {/* Tab 6: Backup & Supabase */}
        <button
          onClick={() => {
            setActiveAdminTab('backup');
            setBackupFeedback(null);
            fetchSupabaseLiveStatus();
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'backup'
              ? 'bg-amber-500 text-slate-950 shadow-md font-black'
              : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
          }`}
        >
          <Database className="w-4 h-4 text-amber-900" />
          <span>النسخ الاحتياطي والربط مع Supabase</span>
        </button>

        {/* Tab 7: AI Studio & Smart Development */}
        <button
          onClick={() => setActiveAdminTab('ai_studio')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'ai_studio'
              ? 'bg-gradient-to-r from-purple-700 to-indigo-800 text-white shadow-md'
              : 'text-slate-700 hover:text-purple-800 bg-white border border-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>تطوير وإعدادات Google AI Studio</span>
        </button>

        {/* Tab 8: Free Admin Grants Log */}
        <button
          onClick={() => setActiveAdminTab('free_grants_log')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer whitespace-nowrap ${
            activeAdminTab === 'free_grants_log'
              ? 'bg-purple-700 text-white shadow-md'
              : 'text-slate-700 hover:text-purple-800 bg-white border border-slate-200'
          }`}
        >
          <Crown className="w-4 h-4 text-purple-600" />
          <span>سجل المنح الإداري المجاني ({freeAdminGrantLogs.length})</span>
        </button>
      </div>

      {/* =========================================================================
          TAB: FREE ADMIN GRANTS LOG & AUDIT TRAIL
         ========================================================================= */}
      {activeAdminTab === 'free_grants_log' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-purple-900 via-slate-900 to-indigo-950 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                <Crown className="w-6 h-6 text-amber-400" />
                <span>سجل تدقيق المنح المجانية الإدارية (Admin Grant Audit Trail)</span>
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                سجل شفاف يوثّق كافة الباقات الممنوحة مجاناً من قِبل الإدارة، شاملاً المنفّذ، الوقت، المستفيد، والسبب.
              </p>
            </div>

            <button
              onClick={() => setIsGrantModalOpen(true)}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs py-2.5 px-4 rounded-xl shadow-md cursor-pointer shrink-0"
            >
              + منح باقة مجانية جديدة 🎁
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-black">
                  <tr>
                    <th className="p-4">النشاط المستفيد</th>
                    <th className="p-4">الباقة الممنوحة</th>
                    <th className="p-4">السعر الأصلي (قبل الخصم)</th>
                    <th className="p-4">منفذ المنح (بواسطة)</th>
                    <th className="p-4">التاريخ والوقت</th>
                    <th className="p-4">سبب المنح / الملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
                  {freeAdminGrantLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        لا توجد سجلات منح مجانية مسجلة حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    freeAdminGrantLogs.map((log: FreeAdminGrantRecord) => (
                      <tr key={log.id} className="hover:bg-slate-50/80">
                        <td className="p-4 text-emerald-700 font-black">{log.businessName}</td>
                        <td className="p-4">
                          <span className="bg-purple-100 text-purple-900 px-2.5 py-1 rounded-full text-[11px] font-black">
                            {log.grantedTier === 'advanced'
                              ? 'الباقة المتقدمة VIP'
                              : log.grantedTier === 'regular'
                              ? 'باقة التشغيل Pro'
                              : log.grantedTier === 'starter'
                              ? 'الباقة الاقتصادية 100 ج.م'
                              : 'الباقة المجانية'}
                          </span>
                        </td>
                        <td className="p-4 font-mono text-slate-500 line-through">
                          {log.originalPriceEgp} ج.م
                        </td>
                        <td className="p-4 text-slate-800">{log.grantedBy}</td>
                        <td className="p-4 font-mono text-slate-600">{log.grantedAt}</td>
                        <td className="p-4 text-slate-600 max-w-xs truncate">{log.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: AI STUDIO SETTINGS & LIVE DEVELOPMENT SANDBOX
         ========================================================================= */}
      {activeAdminTab === 'ai_studio' && (
        <div className="space-y-8">
          {/* Header */}
          <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-2xl space-y-3">
            <div className="inline-flex items-center gap-2 bg-amber-400/20 text-amber-300 text-xs font-black px-3 py-1 rounded-full border border-amber-400/30">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>إدارة وتطوير المنصة الذكية عبر Google AI Studio API</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              لوحة التحكم في الذكاء الاصطناعي والتطوير المباشر للموقع الإنتاجي
            </h2>
            <p className="text-purple-200 text-xs sm:text-sm max-w-3xl leading-relaxed">
              إدارة مفتاح ربط Google AI Studio API، وتفعيل خيارات التطوير الذكي، مع محاكي التطوير المباشر للتعامل مع أي طلب برمجي أو تحسين إنتاجي على منصة MantiqatiX فورياً.
            </p>
          </div>

          {/* AI Autonomous Operations, Meta Pixel & Deferred Commissions Control Center */}
          <div className="bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 border border-purple-500/30 rounded-3xl p-6 sm:p-8 shadow-xl text-white space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-purple-500/20 pb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Bot className="w-5 h-5 text-emerald-400 animate-pulse" />
                  <span className="text-base font-black text-white">
                    منظومة الذكاء الاصطناعي التشغيلية و Meta Pixel والعمولات المؤجلة
                  </span>
                  <span className="bg-emerald-500/20 text-emerald-300 text-xs font-black px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                    مفعل ومتصل ⚡
                  </span>
                </div>
                <p className="text-xs text-purple-200">
                  إدارة العمل أوتوماتيكياً بواسطة Gemini 3.8 Flash، قياس نتائج الإعلانات عبر Meta Pixel (1482950394857210)، ونظام العمولات المؤجل بنسبة 0%.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAIAutonomousModal('autopilot')}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>فتح مديول الذكاء الاصطناعي 🤖</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAIAutonomousModal('meta_pixel')}
                  className="bg-purple-800 hover:bg-purple-700 text-white font-black text-xs px-4 py-2.5 rounded-xl border border-purple-400/40 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4 text-blue-300" />
                  <span>لوحة Meta Pixel و ROAS 🎯</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAIAutonomousModal('deferred_commissions')}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-300 font-black text-xs px-4 py-2.5 rounded-xl border border-amber-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>نظام العمولات المؤجل (0%)</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAIAutonomousModal('android_push')}
                  className="bg-slate-800 hover:bg-slate-700 text-emerald-300 font-black text-xs px-4 py-2.5 rounded-xl border border-emerald-500/30 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  <span>إشعارات تطبيق أندرويد 📱</span>
                </button>
              </div>
            </div>

            {/* Quick KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <span className="text-[11px] text-purple-300 font-bold block">معرف Meta Pixel:</span>
                <span className="text-sm font-mono font-black text-white">{metaPixelConfig.pixelId}</span>
                <span className="text-[10px] text-emerald-400 block mt-1">تتبع الحجوزات والتسجيلات نشط ✓</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <span className="text-[11px] text-purple-300 font-bold block">أحداث Pixel المسجلة:</span>
                <span className="text-xl font-black text-white">{metaPixelEvents.length} حدث</span>
                <span className="text-[10px] text-blue-300 block mt-1">Full Funnel Conversion</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <span className="text-[11px] text-purple-300 font-bold block">حالة نظام العمولات:</span>
                <span className="text-sm font-black text-amber-400">
                  {deferredCommissionConfig.statusMode === 'deferred_standby' ? 'مؤجل على وضع الاستعداد' : 'نشط'}
                </span>
                <span className="text-[10px] text-slate-400 block mt-1">العمولة المطبقة: 0% للتاجر</span>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <span className="text-[11px] text-purple-300 font-bold block">محرك الذكاء الاصطناعي:</span>
                <span className="text-sm font-black text-emerald-400">Gemini 3.8 Flash</span>
                <span className="text-[10px] text-purple-300 block mt-1">تحليل التفضيلات والتوجيهات</span>
              </div>
            </div>
          </div>

          {/* 1. API Key & Settings Panel */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
            <h3 className="font-black text-lg text-slate-900 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-purple-600" />
              <span>إعدادات مفتاح ربط Google AI Studio API والخيارات</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    مفتاح Google AI Studio API (معتمد للخادم الخلفي)
                  </label>
                  <input
                    type="password"
                    value={aiApiKeyInput}
                    onChange={(e) => setAiApiKeyInput(e.target.value)}
                    placeholder="AIzaSy... مفتاح الربط الآمن"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-slate-900"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    يتم حفظ المفتاح بأمان وتمريره للخدمات الخلفية عبر متغيرات البيئة لنموذج <code className="text-purple-600 font-bold">gemini-3.1-flash-lite-image</code> و <code className="text-purple-600 font-bold">gemini-3.8-flash</code>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-800 mb-1.5">
                    نموذج التوليد والتطوير الأساسي المعتمد
                  </label>
                  <select
                    value={aiModelAlias}
                    onChange={(e) => setAiModelAlias(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-900"
                  >
                    <option value="gemini-3.8-flash">gemini-3.8-flash (للمهام البرمجية والنصية المعقدة)</option>
                    <option value="gemini-3.1-flash-lite-image">gemini-3.1-flash-lite-image (لتوليد الصور الاحترافية)</option>
                    <option value="gemini-4-argon">gemini-4-argon (الاستدلال المتقدم)</option>
                  </select>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-4">
                <h4 className="font-black text-sm text-purple-950">خيارات وميزات التطوير الذكي للمنصة:</h4>
                <div className="space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnableImageGen}
                      onChange={(e) => setAiEnableImageGen(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded border-purple-300"
                    />
                    <span className="text-xs font-bold text-slate-800">تفعيل توليد الصور بالذكاء الاصطناعي (Gemini Image Generation)</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnableAssistant}
                      onChange={(e) => setAiEnableAssistant(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded border-purple-300"
                    />
                    <span className="text-xs font-bold text-slate-800">تفعيل المساعد الذكي الهندسي المباشر للإدارة</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnableAutoDesc}
                      onChange={(e) => setAiEnableAutoDesc(e.target.checked)}
                      className="w-4 h-4 text-purple-600 rounded border-purple-300"
                    />
                    <span className="text-xs font-bold text-slate-800">توليد الأوصاف والوصف التسويقي التلقائي للمنتجات والخدمات</span>
                  </label>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => {
                      updateAdminSettings({
                        aiStudioApiKey: aiApiKeyInput,
                        aiDevelopmentOptions: {
                          enableImageGeneration: aiEnableImageGen,
                          enableSmartAssistant: aiEnableAssistant,
                          enableAutoDescriptions: aiEnableAutoDesc,
                          modelAlias: aiModelAlias,
                        },
                      });
                      alert('تم حفظ إعدادات ومفتاح Google AI Studio وتحديث خيارات التطوير الذكي بنجاح!');
                    }}
                    className="w-full bg-purple-700 hover:bg-purple-800 text-white font-black text-xs py-2.5 rounded-xl shadow-md cursor-pointer"
                  >
                    حفظ إعدادات ومفتاح Google AI Studio
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Live AI Studio Development Assistant Model Sandbox */}
          <div className="bg-slate-900 text-white rounded-3xl border border-purple-500/30 p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <div className="inline-flex items-center gap-2 bg-purple-400/20 text-purple-300 text-xs font-black px-3 py-1 rounded-full border border-purple-400/30 mb-2">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>نموذج التطوير المباشر من Google AI Studio (Live Assistant Sandbox)</span>
                </div>
                <h3 className="font-black text-xl text-white">
                  تطوير وإضافة أي ميزة برمجية أو تحسين في الموقع الإنتاجي فورياً
                </h3>
                <p className="text-slate-300 text-xs mt-1 max-w-2xl">
                  اكتب طلبك باللغة العربية أو الإنجليزية (مثل: "أضف حقل جديد لإدارة المواعيد بالعيادات"، أو "قم بتحسين تصميم واجهة سلة المشتريات") وسيقوم النموذج بتقديم الكود والتوجيه الهندسي فورا.
                </p>
              </div>
            </div>

            <form onSubmit={handleRunAiAssistantSandbox} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-black text-purple-200 mb-1.5">
                    طلب التطوير أو التحسين للموقع الإنتاجي
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={aiSandboxPrompt}
                    onChange={(e) => setAiSandboxPrompt(e.target.value)}
                    placeholder="اكتب هنا طلب التطوير أو التعديل البرمجي (مثال: أضف ميزة احتساب نقاط الولاء للعملاء...)"
                    className="w-full bg-slate-800 border border-slate-700 rounded-2xl p-3 text-xs text-white placeholder-slate-400 font-bold focus:border-purple-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-purple-200 mb-1.5">
                    نوع المهمة الهندسية
                  </label>
                  <select
                    value={aiSandboxTaskType}
                    onChange={(e) => setAiSandboxTaskType(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-2xl px-3 py-3 text-xs font-bold text-white focus:border-purple-500 focus:outline-hidden"
                  >
                    <option value="إضافة ميزة برمجية وتوليد كود">إضافة ميزة برمجية وتوليد كود</option>
                    <option value="تحسين وتعديل واجهة المستخدم UX">تحسين وتعديل واجهة المستخدم (UX)</option>
                    <option value="تحسين الأداء وقاعدة البيانات">تحسين الأداء وقاعدة البيانات</option>
                    <option value="مراجعة معمارية النظام (Architecture)">مراجعة معمارية النظام (Architecture)</option>
                  </select>

                  <button
                    type="submit"
                    disabled={aiSandboxLoading}
                    className="w-full mt-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs py-3 rounded-2xl shadow-lg shadow-amber-500/20 cursor-pointer flex items-center justify-center gap-2 transition-all"
                  >
                    {aiSandboxLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                        <span>جارِ التوليد والتطوير الذكي...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>تنفيذ التطوير الذكي عبر AI Studio</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {aiSandboxResult && (
              <div className="bg-slate-800/90 rounded-2xl p-5 border border-purple-500/40 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-700">
                  <span className="text-xs font-black text-amber-300 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>نتيجة الرد والتوصيات البرمجية من نموذج Google AI Studio</span>
                  </span>
                  <button
                    onClick={() => {
                      if (navigator.clipboard) {
                        navigator.clipboard.writeText(aiSandboxResult);
                        alert('تم نسخ كود وتوصيات التطوير إلى الحافظة!');
                      }
                    }}
                    className="bg-slate-700 hover:bg-slate-600 text-purple-200 text-xs font-bold px-3 py-1.5 rounded-xl cursor-pointer flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ النتيجة</span>
                  </button>
                </div>
                <div className="text-xs text-slate-200 font-mono whitespace-pre-wrap leading-relaxed bg-slate-900 p-4 rounded-xl max-h-96 overflow-y-auto">
                  {aiSandboxResult}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: COMMISSION & SUBSCRIPTION RULES (Individual & Bulk Management)
         ========================================================================= */}
      {activeAdminTab === 'commission_rules' && (
        <div className="space-y-6" data-testid="admin-commission-rules-screen">
          {commissionToastMsg && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs p-3.5 rounded-2xl flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2 font-black">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{commissionToastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setCommissionToastMsg(null)}
                className="text-xs text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Hero Rule Explanation & Financial Blueprint Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl border border-indigo-500/30 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 bg-amber-400/20 text-amber-300 text-xs font-black px-3 py-1 rounded-full border border-amber-400/30">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>السياسة المالية وقواعد المنصة (Commission & Subscription Rules)</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  شاشة إعداد قواعد العمولة والاشتراكات لجميع الأنشطة (فردي وجماعي)
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
                  الافتراضي المتبع لجميع الأنشطة الجديدة والحالية هو <strong className="text-emerald-400">"صفر 0" للعمولات وصفر 0 للاشتراكات</strong>. تتيح هذه الشاشة للمسؤول تعديل وتطبيق القواعد المالية لكل نشاط على حدة أو تطبيقها دفعة واحدة على أنشطة متعددة محددة أو على جميع أنشطة المنصة.
                </p>
              </div>

              {/* Top Quick Actions */}
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <button
                  type="button"
                  data-testid="bulk-configure-selected-btn"
                  onClick={() => {
                    if (selectedBizIdsForBulk.length === 0) {
                      alert('يرجى تحديد نشاط واحد على الأقل من الجدول أدناه لتطبيق التعديل الجماعي عليه.');
                      return;
                    }
                    setIsBulkCommissionModalOpen(true);
                  }}
                  className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Coins className="w-4 h-4" />
                  <span>تعديل جماعي للأنشطة المحددة ({selectedBizIdsForBulk.length})</span>
                </button>

                <button
                  type="button"
                  data-testid="bulk-reset-all-zero-btn"
                  onClick={() => {
                    const confirmReset = window.confirm(
                      `هل أنت متأكد من إعادة تعيين جميع أنشطة المنصة (${businesses.length} نشاط) إلى الوضع الافتراضي: كله صفر (0 عمولة و 0 اشتراك)؟`
                    );
                    if (!confirmReset) return;

                    businesses.forEach((b) => {
                      updateBusiness({
                        ...b,
                        commissionType: 'subscription_only',
                        commissionPerOrder: 0,
                        commissionFixed: 0,
                        commissionFixedPerItem: 0,
                        commissionPercentage: 0,
                        commissionPercentagePerItem: 0,
                        monthlySubscriptionFee: 0,
                        adminConfiguredPricing: false,
                      });
                    });
                    setSelectedBizIdsForBulk([]);
                    setCommissionToastMsg(`✅ تم بنجاح تصفير قواعد العمولة والاشتراكات لجميع الـ ${businesses.length} نشاطاً بالمنصة (كله صفر 0)!`);
                  }}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>تصفير الجميع للوضع الافتراضي (كله صفر 0)</span>
                </button>
              </div>
            </div>

            {/* 4 Commission Modes Legend Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700 space-y-1">
                <span className="text-[10px] text-amber-400 font-bold block">1. الوضع الافتراضي العام:</span>
                <span className="text-xs font-black text-emerald-400 block">كله صفر (0 ج.م و 0%)</span>
                <p className="text-[11px] text-slate-300 leading-tight">
                  لا توجد أي عمولات أو اشتراكات حتى يقوم المسؤول بتعيينها يدوياً.
                </p>
              </div>

              <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700 space-y-1">
                <span className="text-[10px] text-amber-400 font-bold block">2. رقم ثابت على الأوردر / القطعة:</span>
                <span className="text-xs font-black text-sky-400 block">Fixed Per Order / Item</span>
                <p className="text-[11px] text-slate-300 leading-tight">
                  مبلغ مقطوع بالجنيه يخصم من محفظة التاجر على كل طلب كامل أو لكل قطعة مباعة.
                </p>
              </div>

              <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700 space-y-1">
                <span className="text-[10px] text-amber-400 font-bold block">3. نسبة مئوية على الأوردر / القطعة:</span>
                <span className="text-xs font-black text-indigo-300 block">Percentage Per Order / Item</span>
                <p className="text-[11px] text-slate-300 leading-tight">
                  نسبة مئوية تحتسب من قيمة الطلب أو قيمة الصنف وتخصم تلقائياً عند إصدار الفاتورة.
                </p>
              </div>

              <div className="p-3.5 bg-slate-800/80 rounded-2xl border border-slate-700 space-y-1">
                <span className="text-[10px] text-amber-400 font-bold block">4. باقة / اشتراك شهري محدد:</span>
                <span className="text-xs font-black text-purple-300 block">Monthly Subscription Fee</span>
                <p className="text-[11px] text-slate-300 leading-tight">
                  قيمة اشتراك شهري بالجنيه تُحدد من الإدارة لكل نشاط وفق الباقة المعتمدة.
                </p>
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                placeholder="بحث باسم النشاط أو التصنيف..."
                value={commissionSearchQuery}
                onChange={(e) => setCommissionSearchQuery(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold w-56 focus:outline-hidden focus:border-amber-500"
              />

              <select
                aria-label="تصفية حسب حالة التسعير"
                value={commissionPricingFilter}
                onChange={(e) => setCommissionPricingFilter(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold cursor-pointer"
              >
                <option value="all">كافة حالات التسعير</option>
                <option value="zero_default">الوضع الافتراضي فقط (كله صفر 0)</option>
                <option value="admin_configured">المحددة من الإدارة فقط</option>
              </select>

              <select
                aria-label="تصفية حسب القطاع"
                value={commissionGroupFilter}
                onChange={(e) => setCommissionGroupFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold cursor-pointer"
              >
                <option value="all">كافة القطاعات الـ 15</option>
                {functionalGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="تصفية حسب المحافظة"
                value={commissionGovFilter}
                onChange={(e) => setCommissionGovFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold cursor-pointer"
              >
                <option value="all">كافة المحافظات</option>
                {Array.from(new Set(businesses.map((b) => b.governorate).filter(Boolean))).map((gov) => (
                  <option key={gov} value={gov}>
                    محافظة {gov}
                  </option>
                ))}
              </select>
            </div>

            {/* Selection Status & Fast Select-All Actions */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">
                المحدد: <strong className="text-amber-600">{selectedBizIdsForBulk.length}</strong> من أصل {businesses.length} نشاط
              </span>
              <button
                type="button"
                onClick={() => {
                  if (selectedBizIdsForBulk.length === businesses.length) {
                    setSelectedBizIdsForBulk([]);
                  } else {
                    setSelectedBizIdsForBulk(businesses.map((b) => b.id));
                  }
                }}
                className="text-xs text-indigo-700 hover:text-indigo-900 font-black underline cursor-pointer"
              >
                {selectedBizIdsForBulk.length === businesses.length ? 'إلغاء تحديد الكل' : 'تحديد جميع الأنشطة'}
              </button>
            </div>
          </div>

          {/* Businesses Commission & Subscription Table */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-black">
                    <th className="py-3.5 px-4 w-12 text-center">
                      <input
                        type="checkbox"
                        aria-label="تحديد الكل"
                        checked={selectedBizIdsForBulk.length > 0 && selectedBizIdsForBulk.length === businesses.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedBizIdsForBulk(businesses.map((b) => b.id));
                          } else {
                            setSelectedBizIdsForBulk([]);
                          }
                        }}
                        className="rounded-md cursor-pointer"
                      />
                    </th>
                    <th className="py-3.5 px-4">النشاط التجاري والموقع</th>
                    <th className="py-3.5 px-4">القطاع الوظيفي</th>
                    <th className="py-3.5 px-4">حالة القاعدة الحالية</th>
                    <th className="py-3.5 px-4">نوع العمولة المحتسبة</th>
                    <th className="py-3.5 px-4">قيمة العمولة (أوردر / قطعة)</th>
                    <th className="py-3.5 px-4">الاشتراك الشهري المحدد</th>
                    <th className="py-3.5 px-4 text-center">إجراءات الإدارة (فردي)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {businesses
                    .filter((biz) => {
                      const matchQuery =
                        !commissionSearchQuery.trim() ||
                        biz.name.toLowerCase().includes(commissionSearchQuery.toLowerCase()) ||
                        biz.category.toLowerCase().includes(commissionSearchQuery.toLowerCase());
                      const matchGov = commissionGovFilter === 'all' || biz.governorate === commissionGovFilter;
                      const matchGroup = commissionGroupFilter === 'all' || biz.functionalGroupId === commissionGroupFilter;
                      const matchPricing =
                        commissionPricingFilter === 'all' ||
                        (commissionPricingFilter === 'zero_default' && !biz.adminConfiguredPricing) ||
                        (commissionPricingFilter === 'admin_configured' && Boolean(biz.adminConfiguredPricing));
                      return matchQuery && matchGov && matchGroup && matchPricing;
                    })
                    .map((biz) => {
                      const isSelected = selectedBizIdsForBulk.includes(biz.id);
                      const isZeroDefault = !biz.adminConfiguredPricing;
                      const group = functionalGroups.find((g) => g.id === biz.functionalGroupId);

                      return (
                        <tr
                          key={biz.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            isSelected ? 'bg-amber-50/50' : ''
                          }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="py-3.5 px-4 text-center">
                            <input
                              type="checkbox"
                              aria-label={`تحديد نشاط ${biz.name}`}
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedBizIdsForBulk([...selectedBizIdsForBulk, biz.id]);
                                } else {
                                  setSelectedBizIdsForBulk(selectedBizIdsForBulk.filter((id) => id !== biz.id));
                                }
                              }}
                              className="rounded-md cursor-pointer"
                            />
                          </td>

                          {/* Business Name and Governorate */}
                          <td className="py-3.5 px-4 font-black text-slate-900 max-w-[220px]">
                            <div className="flex items-center gap-2">
                              <img
                                src={biz.logoUrl}
                                alt={biz.name}
                                className="w-8 h-8 rounded-lg object-cover bg-slate-100 flex-shrink-0"
                              />
                              <div className="truncate">
                                <div className="truncate text-xs">{biz.name}</div>
                                <div className="text-[10px] text-slate-500 font-normal truncate flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                                  <span>{biz.governorate} - {biz.markaz}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Functional Sector */}
                          <td className="py-3.5 px-4">
                            {group ? (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${group.badgeColor}`}>
                                {ICONS_MAP[group.id]}
                                <span>{group.shortName}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">عام</span>
                            )}
                          </td>

                          {/* Rule Status Badge */}
                          <td className="py-3.5 px-4">
                            {isZeroDefault ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 font-black px-2.5 py-0.5 rounded-full text-[10px] border border-emerald-300">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>الوضع الافتراضي (كله صفر 0)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 font-black px-2.5 py-0.5 rounded-full text-[10px] border border-amber-300">
                                <Coins className="w-3 h-3 text-amber-700" />
                                <span>محدد ومخصص من الإدارة</span>
                              </span>
                            )}
                          </td>

                          {/* Commission Mode */}
                          <td className="py-3.5 px-4 font-bold">
                            {isZeroDefault ? (
                              <span className="text-slate-400 text-[11px]">0 عمولة (اشتراك فقط)</span>
                            ) : (
                              <span className="text-slate-900 font-black text-[11px]">
                                {biz.commissionType === 'fixed_per_order'
                                  ? 'ثابت على الأوردر'
                                  : biz.commissionType === 'fixed_per_item'
                                  ? 'ثابت على القطعة'
                                  : biz.commissionType === 'percentage_per_order'
                                  ? 'نسبة على الأوردر'
                                  : biz.commissionType === 'percentage_per_item'
                                  ? 'نسبة على القطعة'
                                  : biz.commissionType === 'all_combined'
                                  ? 'مدمج (ثابت + نسبة)'
                                  : 'اشتراك فقط'}
                              </span>
                            )}
                          </td>

                          {/* Commission Value Breakdown */}
                          <td className="py-3.5 px-4 font-mono font-black">
                            {isZeroDefault ? (
                              <span className="text-emerald-700">0 ج.م / 0%</span>
                            ) : (
                              <div className="space-y-0.5 text-[11px]">
                                {(biz.commissionPerOrder || biz.commissionFixed || 0) > 0 && (
                                  <div className="text-slate-900">
                                    أوردر: {biz.commissionPerOrder || biz.commissionFixed} ج.م
                                  </div>
                                )}
                                {(biz.commissionFixedPerItem || 0) > 0 && (
                                  <div className="text-slate-900">
                                    قطعة: {biz.commissionFixedPerItem} ج.م
                                  </div>
                                )}
                                {(biz.commissionPercentage || 0) > 0 && (
                                  <div className="text-indigo-700">
                                    نسبة أوردر: {biz.commissionPercentage}%
                                  </div>
                                )}
                                {(biz.commissionPercentagePerItem ?? biz.commissionPercentage ?? 0) > 0 && (
                                  <div className="text-indigo-700">
                                    نسبة قطعة: {biz.commissionPercentagePerItem ?? biz.commissionPercentage}%
                                  </div>
                                )}
                                {!biz.commissionPerOrder && !biz.commissionFixed && !biz.commissionFixedPerItem && !biz.commissionPercentage && (
                                  <span className="text-slate-400">0 ج.م</span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Monthly Subscription Fee */}
                          <td className="py-3.5 px-4 font-mono font-black">
                            {isZeroDefault || !biz.monthlySubscriptionFee ? (
                              <span className="text-emerald-700">0 ج.م (افتراضي)</span>
                            ) : (
                              <span className="text-amber-800">{biz.monthlySubscriptionFee} ج.م / شهرياً</span>
                            )}
                          </td>

                          {/* Individual Actions */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                data-testid={`edit-commission-biz-${biz.id}`}
                                onClick={() => setQuickActionCommissionBiz(biz)}
                                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] px-2.5 py-1 rounded-lg border border-amber-500 cursor-pointer shadow-xs transition-colors flex items-center gap-1"
                                title="تعديل القواعد المالية لهذا النشاط فردياً"
                              >
                                <Edit className="w-3 h-3" />
                                <span>تعديل فردي</span>
                              </button>

                              {!isZeroDefault && (
                                <button
                                  type="button"
                                  data-testid={`reset-commission-biz-${biz.id}`}
                                  onClick={() => {
                                    updateBusiness({
                                      ...biz,
                                      commissionType: 'subscription_only',
                                      commissionPerOrder: 0,
                                      commissionFixed: 0,
                                      commissionFixedPerItem: 0,
                                      commissionPercentage: 0,
                                      commissionPercentagePerItem: 0,
                                      monthlySubscriptionFee: 0,
                                      adminConfiguredPricing: false,
                                    });
                                    setCommissionToastMsg(`تم إعادة تعيين النشاط (${biz.name}) إلى الوضع الافتراضي: كله صفر 0 بنجاح!`);
                                  }}
                                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] px-2 py-1 rounded-lg border border-slate-200 cursor-pointer transition-colors"
                                  title="إعادة النشاط للوضع الافتراضي (كله صفر)"
                                >
                                  تصفير (0)
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* BULK COMMISSION & SUBSCRIPTION RULES MODAL */}
          {isBulkCommissionModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
              dir="rtl"
            >
              <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 max-w-xl w-full shadow-2xl space-y-5 text-right">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-700 flex items-center justify-center font-black">
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        تعديل جماعي لقواعد العمولة والاشتراكات
                      </h3>
                      <p className="text-[11px] text-slate-500 font-bold">
                        سيتم تطبيق القواعد التالية على عدد ({selectedBizIdsForBulk.length}) نشاط محدد دفعة واحدة.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBulkCommissionModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-amber-950 text-xs font-bold leading-relaxed">
                  💡 تذكير: يمكنك اختيار تطبيق أي نمط عمولة (ثابت أو نسبة على الأوردر أو القطعة) أو تطبيق خيار "كله صفر 0" دفعة واحدة.
                </div>

                {/* Bulk Commission Type Selector */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-black text-slate-800">
                    نمط احتساب العمولة الجماعي:
                  </label>
                  <select
                    value={bulkCommissionType}
                    onChange={(e) => setBulkCommissionType(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 cursor-pointer"
                  >
                    <option value="subscription_only">الوضع الافتراضي (0 عمولة - اشتراك فقط أو كله صفر)</option>
                    <option value="fixed_per_order">مبلغ ثابت على الأوردر (Fixed per order)</option>
                    <option value="fixed_per_item">مبلغ ثابت على القطعة (Fixed per item)</option>
                    <option value="percentage_per_order">نسبة مئوية على إجمالي الأوردر (% per order)</option>
                    <option value="percentage_per_item">نسبة مئوية على كل قطعة (% per item)</option>
                    <option value="all_combined">مدمج شامل (ثابت + نسبة)</option>
                  </select>
                </div>

                {/* Conditional Inputs */}
                {(bulkCommissionType === 'fixed_per_order' || bulkCommissionType === 'all_combined') && (
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      مبلغ العمولة الثابت على الأوردر (ج.م):
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bulkCommissionFixedOrder}
                      onChange={(e) => setBulkCommissionFixedOrder(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                )}

                {(bulkCommissionType === 'fixed_per_item' || bulkCommissionType === 'all_combined') && (
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      مبلغ العمولة الثابت على القطعة (ج.م لكل قطعة):
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={bulkCommissionFixedItem}
                      onChange={(e) => setBulkCommissionFixedItem(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                )}

                {(bulkCommissionType === 'percentage_per_order' || bulkCommissionType === 'all_combined') && (
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      نسبة العمولة على الأوردر (%):
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={bulkCommissionPercentageOrder}
                      onChange={(e) => setBulkCommissionPercentageOrder(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                )}

                {(bulkCommissionType === 'percentage_per_item' || bulkCommissionType === 'all_combined') && (
                  <div>
                    <label className="block text-[11px] font-black text-slate-700 mb-1">
                      نسبة العمولة على القطعة (% لكل قطعة):
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={bulkCommissionPercentageItem}
                      onChange={(e) => setBulkCommissionPercentageItem(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                )}

                {/* Bulk Subscription Fee */}
                <div>
                  <label className="block text-[11px] font-black text-slate-700 mb-1">
                    قيمة الاشتراك الشهري المطبق (ج.م) [0 للوضع المجاني الافتراضي]:
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bulkMonthlySubFee}
                    onChange={(e) => setBulkMonthlySubFee(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsBulkCommissionModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    إلغاء
                  </button>

                  <button
                    type="button"
                    data-testid="confirm-bulk-apply-btn"
                    onClick={() => {
                      const isZeroConfig =
                        bulkCommissionType === 'subscription_only' &&
                        bulkCommissionFixedOrder === 0 &&
                        bulkCommissionFixedItem === 0 &&
                        bulkCommissionPercentageOrder === 0 &&
                        bulkCommissionPercentageItem === 0 &&
                        bulkMonthlySubFee === 0;

                      businesses
                        .filter((b) => selectedBizIdsForBulk.includes(b.id))
                        .forEach((biz) => {
                          updateBusiness({
                            ...biz,
                            commissionType: bulkCommissionType,
                            commissionPerOrder: bulkCommissionFixedOrder,
                            commissionFixed: bulkCommissionFixedOrder,
                            commissionFixedPerItem: bulkCommissionFixedItem,
                            commissionPercentage: bulkCommissionPercentageOrder,
                            commissionPercentagePerItem: bulkCommissionPercentageItem,
                            monthlySubscriptionFee: bulkMonthlySubFee,
                            adminConfiguredPricing: !isZeroConfig,
                          });
                        });

                      setIsBulkCommissionModalOpen(false);
                      setCommissionToastMsg(
                        `✅ تم بنجاح تطبيق قواعد العمولة والاشتراكات المحدثة على (${selectedBizIdsForBulk.length}) نشاط تجاري!`
                      );
                    }}
                    className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>تطبيق التعديلات على ({selectedBizIdsForBulk.length}) نشاط الآن</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB: BILLING & COMMISSION (Mandatory Request Feature)
         ========================================================================= */}
      {activeAdminTab === 'billing' && (
        <div className="space-y-6">
          {billingActionMsg && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs p-3.5 rounded-2xl flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{billingActionMsg}</span>
              </div>
              <button
                onClick={() => setBillingActionMsg(null)}
                className="text-xs text-slate-400 hover:text-slate-600 font-bold"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Explanation Banner */}
          <div className="bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-teal-500/10 border border-amber-300/80 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500 text-slate-950 rounded-2xl flex-shrink-0 mt-0.5">
                <Coins className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-black text-sm text-slate-900">
                  نظام احتساب العمولات والاشتراكات والسداد وتجميد الأنشطة (خاص بالإدارة العليا)
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  • <strong>الوضع الافتراضي المتبع مع أي أحد (كله صفر `0`):</strong> تبدأ جميع الأنشطة بـ `0` عمولة و`0` اشتراك شهري، ولا يُفرض أي مبلغ إلا بتحديد الإدارة.
                  <br />
                  • <strong>أنماط احتساب العمولة من الإدارة:</strong> رقم ثابت على الأوردر (`fixed_per_order`)، أو رقم ثابت على القطعة (`fixed_per_item`)، أو نسبة مئوية على الأوردر (`percentage_per_order`)، أو نسبة مئوية على القطعة (`percentage_per_item`) — وتحتسب وتُخصم تلقائياً من محفظة صاحب العمل عند كل طلب.
                  <br />
                  • <strong>قاعدة الـ 5 أيام:</strong> في حال عدم سداد الاشتراك الشهري المحدد في موعده، يتلقى المشترك إشعاراً يومياً لمدة 5 أيام، وبعد اليوم الخامس يتم <strong>تجميد نشاط الصفحة تلقائياً</strong> لحين السداد.
                </p>
              </div>
            </div>

            {/* Legal Disclaimer Box */}
            <div className="p-3.5 bg-white/90 rounded-2xl border border-amber-200 text-xs text-slate-800 leading-relaxed font-bold shadow-xs">
              ⚖️ <strong>إخلاء المسؤولية القانونية:</strong> منصة MantiqatiX هي منصة تسويقية وتوفير المنتج الذي يساعد على الانتشار والتواجد الرقمي؛ المنصة ليست وسيطاً مادياً بين أي طرفين وليس لها أي تعاملات أو معرفة سابقة بمقدم الخدمة، ولا تقوم بتقديم خدمات لوجيستية أو غيرها، ودون أدنى مسئولية عليها.
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-bold">تصفية حسب المحافظة:</span>
                <select
                  value={billingGovFilter}
                  onChange={(e) => setBillingGovFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <option value="all">كافة المحافظات المصرية</option>
                  {Array.from(new Set(businesses.map((b) => b.governorate).filter(Boolean))).map((gov) => (
                    <option key={gov} value={gov}>
                      محافظة {gov}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <span className="font-bold">حالة السداد:</span>
                <select
                  value={billingStatusFilter}
                  onChange={(e) => setBillingStatusFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="paid">مسدد ومعتمد (ساري)</option>
                  <option value="overdue">متأخر (ضمن مهلة الـ 5 أيام)</option>
                  <option value="frozen">مجمد لعدم السداد (&gt; 5 أيام)</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              الأنشطة المعروضة: {businesses.length} نشاط
            </div>
          </div>

          {/* Businesses Billing Table */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <th className="py-3.5 px-4">النشاط والموقع (مصر)</th>
                    <th className="py-3.5 px-4">التصنيف الوظيفي</th>
                    <th className="py-3.5 px-4">تاريخ التسجيل</th>
                    <th className="py-3.5 px-4">يوم السداد الشهري</th>
                    <th className="py-3.5 px-4">نوع الاشتراك</th>
                    <th className="py-3.5 px-4">الاشتراك الشهري</th>
                    <th className="py-3.5 px-4">حالة السداد / المهلة</th>
                    <th className="py-3.5 px-4">بوابة سداد PAYMOB</th>
                    <th className="py-3.5 px-4 text-center">إجراءات الإدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businesses
                    .filter((b) => {
                      const matchGov = billingGovFilter === 'all' || b.governorate === billingGovFilter;
                      const matchStatus =
                        billingStatusFilter === 'all' ||
                        (billingStatusFilter === 'frozen' && (b.isFrozen || b.overdueDaysCount > 5)) ||
                        (billingStatusFilter === 'overdue' && !b.isFrozen && b.overdueDaysCount > 0 && b.overdueDaysCount <= 5) ||
                        (billingStatusFilter === 'paid' && !b.isFrozen && b.overdueDaysCount === 0);
                      return matchGov && matchStatus;
                    })
                    .map((biz) => {
                      const { totalCommission } = calculateBusinessCommission(
                        biz.totalOrdersCount,
                        biz.commissionPerOrder
                      );
                      const freezeStatus = evaluatePaymentFreezeStatus(
                        biz.paymentStatus,
                        biz.overdueDaysCount,
                        OVERDUE_GRACE_PERIOD_DAYS
                      );
                      const group = functionalGroups.find((g) => g.id === biz.functionalGroupId);

                      return (
                        <tr
                          key={biz.id}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            biz.isFrozen || biz.overdueDaysCount > 5 ? 'bg-rose-50/40' : ''
                          }`}
                        >
                          {/* Business Name and Egyptian Location */}
                          <td className="py-3.5 px-4 font-bold text-slate-900 max-w-[220px]">
                            <div className="flex items-center gap-2">
                              <img
                                src={biz.logoUrl}
                                alt={biz.name}
                                className="w-8 h-8 rounded-lg object-cover bg-slate-100 flex-shrink-0"
                              />
                              <div className="truncate">
                                <div className="truncate">{biz.name}</div>
                                <div className="text-[10px] text-slate-500 font-normal truncate flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                                  <span>
                                    {formatEgyptianLocation(biz.governorate, biz.markaz, biz.village)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Functional Group */}
                          <td className="py-3.5 px-4">
                            {group ? (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${group.badgeColor}`}>
                                {ICONS_MAP[group.id]}
                                <span>{group.shortName}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">غير محدد</span>
                            )}
                          </td>

                          {/* Registration Date */}
                          <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                            {biz.registrationDate || biz.createdAt || '2026-01-10'}
                          </td>

                          {/* Payment Due Day */}
                          <td className="py-3.5 px-4 text-slate-800 font-black">
                            <span>يوم {biz.paymentDueDay || 1} من كل شهر</span>
                            <span className="block text-[10px] text-slate-400 font-normal">
                              استحقاق: {biz.paymentDueDate || 'شهري'}
                            </span>
                          </td>

                          {/* Commission Mode */}
                          <td className="py-3.5 px-4">
                            {biz.adminConfiguredPricing ? (
                              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-900 font-black px-2.5 py-1 rounded-md text-[11px] border border-amber-300">
                                {biz.commissionType === 'fixed_per_order'
                                  ? `ثابت/أوردر (${biz.commissionPerOrder || biz.commissionFixed || 0} ج.م)`
                                  : biz.commissionType === 'fixed_per_item'
                                  ? `ثابت/قطعة (${biz.commissionFixedPerItem || 0} ج.م)`
                                  : biz.commissionType === 'percentage_per_order'
                                  ? `نسبة/أوردر (${biz.commissionPercentage || 0}%)`
                                  : biz.commissionType === 'percentage_per_item'
                                  ? `نسبة/قطعة (${biz.commissionPercentagePerItem ?? biz.commissionPercentage ?? 0}%)`
                                  : biz.commissionType === 'all_combined'
                                  ? 'مدمج (ثابت + نسبة)'
                                  : 'اشتراك فقط (0 عمولة)'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 font-black px-2.5 py-1 rounded-md text-[11px] border border-emerald-200">
                                كله صفر افتراضياً (0)
                              </span>
                            )}
                          </td>

                          {/* Monthly Subscription Fee & Deduction Info */}
                          <td className="py-3.5 px-4">
                            <span className="font-black text-emerald-700 block">
                              {biz.adminConfiguredPricing && (biz.monthlySubscriptionFee || 0) > 0
                                ? `${biz.monthlySubscriptionFee} ج.م / شهرياً`
                                : '0 ج.م (الوضع الافتراضي)'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {biz.adminConfiguredPricing
                                ? 'يُخصم من محفظة صاحب العمل'
                                : 'بدون عمولات أو اشتراك حتى تحديد الإدارة'}
                            </span>
                          </td>

                          {/* Overdue & 5-day warning / freeze status */}
                          <td className="py-3.5 px-4">
                            {biz.isFrozen || biz.overdueDaysCount > 5 ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 bg-rose-600 text-white font-black px-2.5 py-0.5 rounded-md text-[10px] shadow-xs">
                                  <Ban className="w-3 h-3" />
                                  <span>النشاط مجمد</span>
                                </span>
                                <span className="block text-[10px] text-rose-700 font-bold">
                                  تجاوز مهلة الـ 5 أيام ({biz.overdueDaysCount} يوم تأخر)
                                </span>
                              </div>
                            ) : biz.overdueDaysCount > 0 ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 bg-amber-500 text-slate-950 font-black px-2 py-0.5 rounded-md text-[10px]">
                                  <BellRing className="w-3 h-3" />
                                  <span>إشعار يومي ({biz.overdueDaysCount} من 5)</span>
                                </span>
                                <span className="block text-[10px] text-amber-800">
                                  متبقي {5 - biz.overdueDaysCount} أيام قبل التجميد
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-md text-[10px]">
                                  <CheckCheck className="w-3 h-3" />
                                  <span>مسدد ومعتمد</span>
                                </span>
                                {biz.lastPaymentDate && (
                                  <span className="block text-[9px] text-slate-400 font-mono">
                                    آخر سداد: {biz.lastPaymentDate}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Paymob Gateway Configuration Cell */}
                          <td className="py-3.5 px-4">
                            {biz.paymobConfig?.enabled ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 font-extrabold px-2 py-0.5 rounded-md border border-blue-200 text-[10px]">
                                  <CreditCard className="w-3 h-3 text-blue-600" />
                                  <span>مفعل: {biz.paymobConfig.feePercentage}% {biz.paymobConfig.feeFixed > 0 ? `+ ${biz.paymobConfig.feeFixed}ج.م` : ''}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openPaymobSettings(biz)}
                                  className="block text-[10px] text-blue-600 hover:text-blue-800 font-bold underline cursor-pointer"
                                >
                                  تعديل الرسوم والقنوات
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-500 font-medium px-2 py-0.5 rounded-md text-[10px]">
                                  معطل من الإدارة
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openPaymobSettings(biz)}
                                  className="block text-[10px] text-emerald-700 hover:text-emerald-900 font-bold underline cursor-pointer"
                                >
                                  تفعيل وضبط Paymob
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Admin Action Buttons */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {/* 0. Configure Commission & Subscription Button */}
                              <button
                                type="button"
                                onClick={() => setQuickActionCommissionBiz(biz)}
                                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[10px] px-2.5 py-1 rounded-lg border border-amber-500 transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                                title="تحديد العمولة (ثابت أو نسبة على الأوردر أو القطعة) والاشتراك الشهري أو تصفيرها (0)"
                              >
                                <Coins className="w-3 h-3" />
                                <span>تحديد العمولة والاشتراك</span>
                              </button>

                              {/* Paymob Settings Quick Button */}
                              <button
                                onClick={() => openPaymobSettings(biz)}
                                className="bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] px-2 py-1 rounded-lg border border-blue-200 transition-colors cursor-pointer flex items-center gap-1"
                                title="تحديد وسيلة سداد Paymob ونسبة التكلفة لهذا النشاط"
                              >
                                <CreditCard className="w-3 h-3 text-blue-600" />
                                <span>إدارة Paymob</span>
                              </button>

                              {/* 1. Confirm Payment Button */}
                              <button
                                onClick={() => {
                                  confirmAdminPayment(biz.id);
                                  setBillingActionMsg(
                                    `تم تأكيد سداد النشاط (${biz.name}) بنجاح، وتجديد الاشتراك وفك التجميد.`
                                  );
                                }}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                                title="تأكيد سداد المستحقات وتجديد النشاط لشهر قادم"
                              >
                                <CheckCheck className="w-3 h-3" />
                                <span>تأكيد السداد</span>
                              </button>


                              {/* 3. Manual Freeze/Unfreeze toggle */}
                              <button
                                onClick={() => {
                                  toggleBusinessFreeze(biz.id);
                                  setBillingActionMsg(
                                    `تم تبديل حالة تجميد النشاط (${biz.name}) يدوياً من الإدارة.`
                                  );
                                }}
                                className={`text-[10px] font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                                  biz.isFrozen
                                    ? 'bg-slate-800 text-white hover:bg-slate-700'
                                    : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                }`}
                                title="تجميد أو إلغاء تجميد صفحة النشاط يدوياً"
                              >
                                {biz.isFrozen ? 'فك التجميد' : 'تجميد فوري'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: TAXONOMY & FUNCTIONAL GROUPS (User Request Feature)
         ========================================================================= */}
      {activeAdminTab === 'taxonomy' && (
        <div className="space-y-6">
          <div className="bg-indigo-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-indigo-400 text-indigo-950 text-xs font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" />
                  منظومة التصنيف الوظيفي (Functional Groups & Taxonomy)
                </span>
                <span className="text-indigo-200 text-xs">مهيأة للتطوير والتوسعة لكل قطاع</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black">
                تقسيم الأنشطة إلى مجموعات وظيفية متخصصة
              </h2>
              <p className="text-indigo-200 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
                تقوم هذه المنظومة بفصل وتجميع الأنشطة (مطاعم، سوبرماركت، صيدليات، أزياء، ورش صيانة...) في قطاعات وظيفية ذكية، لتسهيل إضافة خصائص برمجية متخصصة لكل قطاع في المستقبل (مثل إضافات الوجبات للمطاعم، الروشتات للصيدليات، حجز المواعيد للخدمات).
              </p>
            </div>

            <button
              onClick={() => setIsNewCatModalOpen(true)}
              className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer self-start md:self-auto"
            >
              <FolderPlus className="w-4 h-4" />
              <span>إضافة تصنيف تجاري جديد</span>
            </button>
          </div>

          {/* Functional Groups Grid with Capabilities */}
          <div>
            <h3 className="font-extrabold text-base text-slate-900 mb-4 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>المجموعات الوظيفية المعتمدة في MantiqatiX ({functionalGroups.length} مجموعات):</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {functionalGroups.map((group) => {
                const groupBizList = businesses.filter((b) => b.functionalGroupId === group.id);
                const groupCats = categories.filter((c) => c.functionalGroupId === group.id);

                return (
                  <div
                    key={group.id}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow"
                  >
                    <div>
                      {/* Top Header of Card */}
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2.5 bg-slate-100 rounded-2xl">
                            {ICONS_MAP[group.id]}
                          </div>
                          <div>
                            <h4 className="font-black text-sm text-slate-900">{group.name}</h4>
                            <span className="text-[11px] text-slate-400 font-medium">
                              {group.englishName}
                            </span>
                          </div>
                        </div>

                        <span className="bg-slate-900 text-white font-black text-xs px-2.5 py-1 rounded-xl">
                          {groupBizList.length} أنشطة
                        </span>
                      </div>

                      {/* Description */}
                      <p className="text-xs text-slate-600 leading-relaxed mb-4">
                        {group.description}
                      </p>

                      {/* Associated Categories Pills */}
                      <div className="space-y-1.5 mb-4">
                        <span className="text-[11px] font-bold text-slate-400 block">
                          التصنيفات المندرجة تحت هذا القطاع ({groupCats.length}):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {groupCats.map((c) => (
                            <span
                              key={c.id}
                              className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg border border-slate-200 font-semibold"
                            >
                              {c.name}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Specialized Roadmap Modules */}
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <span className="text-[11px] font-black text-slate-800 block">
                          الخصائص التخصصية ومسار التطوير:
                        </span>
                        <div className="space-y-1.5">
                          {group.futureFeatures.map((feat, idx) => (
                            <div
                              key={idx}
                              className="bg-slate-50 p-2 rounded-xl border border-slate-200/70 text-[11px] flex items-center justify-between gap-2"
                            >
                              <span className="font-bold text-slate-800 truncate">{feat.title}</span>
                              <span
                                className={`text-[9px] font-black px-1.5 py-0.2 rounded-full flex-shrink-0 ${
                                  feat.status === 'active'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : feat.status === 'in_development'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {feat.status === 'active'
                                  ? 'جاهز'
                                  : feat.status === 'in_development'
                                  ? 'تطوير'
                                  : 'مخطط'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Footer Activity Count and Quick Switcher */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-medium">الأنشطة المسجلة:</span>
                      <span className="font-extrabold text-emerald-700">
                        {groupBizList.length} مشترك
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Categories Management List */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-black text-base text-slate-900">
                  جدول التصنيفات التجارية ومجموعاتها الوظيفية
                </h3>
                <p className="text-xs text-slate-500">
                  يمكنك مراجعة جميع التصنيفات وتعديل المجموعات الوظيفية المقترنة بها أو إضافة تصنيفات جديدة.
                </p>
              </div>

              <button
                onClick={() => setIsNewCatModalOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة تصنيف جديد</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <th className="py-3 px-4">اسم التصنيف</th>
                    <th className="py-3 px-4">التصنيف الوظيفي التابع له</th>
                    <th className="py-3 px-4">الوصف</th>
                    <th className="py-3 px-4">الأنشطة المرتبطة</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => {
                    const group = functionalGroups.find((g) => g.id === cat.functionalGroupId);
                    const bizCount = businesses.filter(
                      (b) => b.categoryId === cat.id || b.category === cat.name
                    ).length;

                    return (
                      <tr key={cat.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900">{cat.name}</td>
                        <td className="py-3 px-4">
                          {group ? (
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${group.badgeColor}`}>
                              {ICONS_MAP[group.id]}
                              <span>{group.name}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">غير محدد</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                          {cat.description || '—'}
                        </td>
                        <td className="py-3 px-4 font-black text-slate-800">
                          {bizCount} نشاط
                        </td>
                        <td className="py-3 px-4 text-center">
                          {cat.isCustom ? (
                            <button
                              onClick={() => {
                                if (window.confirm(`هل أنت متأكد من حذف تصنيف (${cat.name})؟`)) {
                                  deleteCategory(cat.id);
                                }
                              }}
                              className="text-rose-500 hover:text-rose-700 font-bold p-1"
                              title="حذف هذا التصنيف المخصص"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[10px]">نظام أساسي</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: BUSINESSES
         ========================================================================= */}
      {activeAdminTab === 'businesses' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-lg text-slate-900">
                قائمة الأنشطة التجارية المسجلة في مصر ({businesses.length})
              </h3>
              <p className="text-xs text-slate-500">
                لكل نشاط صفحة تعريفية كاملة بغلاف وشعار، وتصنيف وظيفي، ورابط كتالوج مباشر للزبائن.
              </p>
            </div>
            <button
              onClick={() => setIsBizModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>إضافة نشاط تجاري</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {businesses.map((b) => {
              const productCount = products.filter((p) => p.businessId === b.id).length;
              const sub = subscribers.find((s) => s.businessId === b.id);
              const group = functionalGroups.find((g) => g.id === b.functionalGroupId);

              return (
                <div
                  key={b.id}
                  className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
                >
                  <div>
                    {/* Cover Photo */}
                    <div className="relative h-28 bg-slate-800">
                      <img
                        src={b.coverUrl}
                        alt={b.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <span className="bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/20">
                          {b.category}
                        </span>
                        {group && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${group.badgeColor}`}>
                            {group.shortName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Logo & Info */}
                    <div className="p-4 relative -mt-8">
                      <div className="flex items-start gap-3">
                        <img
                          src={b.logoUrl}
                          alt={b.name}
                          className="w-14 h-14 rounded-2xl ring-4 ring-white object-cover bg-white shadow-md flex-shrink-0"
                        />
                        <div className="pt-6 min-w-0 flex-1">
                          <h4 className="font-extrabold text-sm text-slate-900 truncate">
                            {b.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                            <span>{formatEgyptianLocation(b.governorate, b.markaz, b.village)}</span>
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>سعة الكتالوج:</span>
                          <span className="font-bold text-emerald-700">
                            {productCount} من 150 صنف
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-600">
                          <span>المشترك المخصص:</span>
                          <span className="font-bold text-slate-800 truncate max-w-[140px]">
                            {sub ? sub.fullName : 'لم يحدد بعد'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-600">
                          <span>واتساب النشاط:</span>
                          <span dir="ltr" className="font-mono text-[11px] text-slate-800">
                            {b.ownerWhatsApp}
                          </span>
                        </div>

                        {/* Paymob Gateway Badge */}
                        <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                          <span>بوابة PAYMOB:</span>
                          {b.paymobConfig?.enabled ? (
                            <span className="font-extrabold text-[10px] text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                              <CreditCard className="w-3 h-3" />
                              <span>مفعلة (+{b.paymobConfig.feePercentage}% {b.paymobConfig.feeFixed > 0 ? `+ ${b.paymobConfig.feeFixed}ج.م` : ''})</span>
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">معطلة من الإدارة</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-1.5 flex-wrap">
                    <button
                      onClick={() => openPaymobSettings(b)}
                      className={`text-xs font-bold px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer transition-colors ${
                        b.paymobConfig?.enabled
                          ? 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                      }`}
                      title="إعداد وسيلة سداد Paymob وتكلفتها لهذا النشاط"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      <span>{b.paymobConfig?.enabled ? 'إدارة Paymob' : 'تفعيل Paymob'}</span>
                    </button>

                    <button
                      onClick={() => handleCopyStoreLink(b)}
                      className="text-xs text-slate-700 hover:text-emerald-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === b.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">تم نسخ الرابط!</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" />
                          <span>رابط الكتالوج</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        setSelectedBusinessId(b.id);
                        setCurrentView('public_storefront');
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <span>معاينة</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: SUBSCRIBERS & DIRECT PASSWORDS
         ========================================================================= */}
      {activeAdminTab === 'subscribers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-lg text-slate-900">
                قائمة المشتركين وكلمات المرور المحددة من الإدارة
              </h3>
              <p className="text-xs text-slate-500">
                يمكنك هنا رؤية كلمة مرور كل مشترك وتعديلها أو نسخها له، مع إمكانية إرسال دعوة Gmail اختياريًا.
              </p>
            </div>
            <button
              onClick={() => {
                setIsSubModalOpen(true);
                generateRandomPassword();
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>تعيين مشترك جديد</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <th className="py-3.5 px-4">المشترك</th>
                    <th className="py-3.5 px-4">النشاط المخصص</th>
                    <th className="py-3.5 px-4">اسم المستخدم</th>
                    <th className="py-3.5 px-4">كلمة المرور (المحددة)</th>
                    <th className="py-3.5 px-4">طريقة التعيين</th>
                    <th className="py-3.5 px-4 text-center">نسخ البيانات</th>
                    <th className="py-3.5 px-4 text-center">دعوة Gmail</th>
                    <th className="py-3.5 px-4 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subscribers.map((sub) => {
                    const assignedBiz = businesses.find((b) => b.id === sub.businessId);
                    const isVisible = showPasswordMap[sub.id] || false;

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{sub.fullName}</div>
                          <div className="text-[11px] text-slate-400">{sub.email}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          {assignedBiz ? (
                            <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              {assignedBiz.name}
                            </span>
                          ) : (
                            <span className="text-slate-400">غير مخصص</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                          {sub.username || sub.email.split('@')[0]}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                              {isVisible ? sub.password || 'غير محددة' : '••••••••'}
                            </span>
                            <button
                              onClick={() => togglePasswordVisibility(sub.id)}
                              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                              title={isVisible ? 'إخفاء' : 'إظهار كلمة المرور'}
                            >
                              {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                              sub.authMethod === 'direct_password'
                                ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                : 'bg-blue-100 text-blue-900 border border-blue-200'
                            }`}
                          >
                            {sub.authMethod === 'direct_password'
                              ? 'تعيين مباشر (بدون إيميل)'
                              : 'دعوة Gmail'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => handleCopyCredentials(sub.id)}
                            className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                          >
                            {copiedId === sub.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700">تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ للواتساب</span>
                              </>
                            )}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <a
                            href={sendGmailInvite(sub.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-red-200"
                            title="فتح نافذة كتابة رسالة دعوة رسمية في Gmail"
                          >
                            <Mail className="w-3 h-3 text-red-600" />
                            <span>Gmail</span>
                          </a>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <button
                            onClick={() => {
                              if (window.confirm(`هل أنت متأكد من حذف المشترك (${sub.fullName})؟`)) {
                                deleteSubscriber(sub.id);
                              }
                            }}
                            className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: SETTINGS
         ========================================================================= */}
      {activeAdminTab === 'settings' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="font-extrabold text-lg text-slate-900">
              إعدادات إدارة منصة MantiqatiX والواتساب الرسمي
            </h3>
            <p className="text-xs text-slate-500">
              هذه الإعدادات تحدد رقم واتساب الإدارة لزر "طلب كتالوج النشاط" وكلمة مرور تسجيل الدخول كإدارة عامة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                رقم واتساب إدارة المنصة (المرتبط بزر طلب الكتالوج)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-amber-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  dir="ltr"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-3 py-2.5 text-xs text-slate-900 text-right font-bold"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                الزبون عندما يضغط "طلب كتالوج النشاط" بالأعلى يتم توجيهه مباشرة لهذا الرقم.
              </p>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                كلمة مرور لوحة الإدارة العامة
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-amber-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={adminPassInput}
                  onChange={(e) => setAdminPassInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-3 py-2.5 text-xs text-slate-900 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                العمولة الافتراضية لكل طلب جديد (بالجنيه المصري ج.م - سري)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={platformCommissionInput}
                onChange={(e) => setPlatformCommissionInput(parseFloat(e.target.value) || 0.01)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-bold"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                القيمة الافتراضية المحددة هي 0.01 جنيه مصري لكل طلب.
              </p>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-800 mb-1.5">
                العملة المعتمدة للمنصة
              </label>
              <input
                type="text"
                disabled
                value="الجنيه المصري (ج.م)"
                className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-700 font-bold cursor-not-allowed"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              onClick={() => {
                updateAdminSettings({
                  adminWhatsApp: adminPhone,
                  adminPassword: adminPassInput,
                  defaultCommissionPerOrder: platformCommissionInput,
                  currency: 'ج.م',
                  platformName: 'MantiqatiX',
                });
                alert('تم حفظ إعدادات إدارة MantiqatiX بنجاح!');
              }}
              className="bg-slate-900 hover:bg-slate-800 text-white font-black text-xs px-6 py-2.5 rounded-xl shadow-md cursor-pointer"
            >
              حفظ إعدادات المنصة
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB: BACKUP & RESTORE
         ========================================================================= */}
      {activeAdminTab === 'backup' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6">
          <div>
            <h3 className="font-extrabold text-lg text-slate-900">
              النسخ الاحتياطي واستعادة قاعدة بيانات MantiqatiX
            </h3>
            <p className="text-xs text-slate-500">
              تصدير واستيراد كامل لكافة المشتركين، كلمات المرور، الأنشطة، الكتالوجات (حتى 150 صنف)، والتصنيف الوظيفي.
            </p>
          </div>

          {backupFeedback && (
            <div
              className={`p-4 rounded-2xl text-xs font-bold ${
                backupFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                  : 'bg-rose-50 text-rose-800 border border-rose-300'
              }`}
            >
              {backupFeedback.message}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-4">
              <h4 className="font-black text-sm text-amber-950 flex items-center gap-2">
                <Download className="w-4 h-4 text-amber-600" />
                <span>تصدير نسخة احتياطية (Export JSON)</span>
              </h4>
              <p className="text-xs text-amber-900 leading-relaxed">
                حفظ ملف JSON كامل على جهازك يشمل كافة بيانات الأنشطة، المشتركين، كلمات المرور السرية، والعمولات.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={downloadBackupFile}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>تنزيل ملف النسخة الاحتياطية (.json)</span>
                </button>
                <button
                  onClick={() => {
                    const text = exportBackupJSON();
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(text);
                      setIsCopiedBackupJson(true);
                      setTimeout(() => setIsCopiedBackupJson(false), 2000);
                    }
                  }}
                  className="bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 font-bold text-xs px-3 py-2.5 rounded-xl cursor-pointer"
                >
                  {isCopiedBackupJson ? 'تم النسخ!' : 'نسخ نص JSON'}
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <h4 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>استعادة نسخة احتياطية (Import JSON)</span>
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                الصق نص النسخة الاحتياطية أو اختر ملفاً لاسترجاع كافة الأنشطة والمشتركين بدقة.
              </p>
              <textarea
                rows={3}
                value={backupPasteText}
                onChange={(e) => setBackupPasteText(e.target.value)}
                placeholder="الصق محتوى ملف JSON هنا..."
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-[11px] font-mono"
              />
              <button
                onClick={() => {
                  if (!backupPasteText.trim()) {
                    setBackupFeedback({ type: 'error', message: 'يرجى لصق كود النسخة الاحتياطية أولاً.' });
                    return;
                  }
                  const res = importBackupJSON(backupPasteText);
                  if (res.success && res.counts) {
                    setBackupFeedback({
                      type: 'success',
                      message: `تمت الاستعادة بنجاح! (${res.counts.businesses} نشاط، ${res.counts.products} منتج، ${res.counts.subscribers} مشترك).`,
                    });
                    setBackupPasteText('');
                  } else {
                    setBackupFeedback({
                      type: 'error',
                      message: res.error || 'فشلت الاستعادة، الملف غير صالح.',
                    });
                  }
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2.5 rounded-xl shadow-xs cursor-pointer"
              >
                تطبيق واستعادة البيانات
              </button>
            </div>
          </div>

          {/* Supabase Production Database Integration & Live Synchronization */}
          <div className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white border border-emerald-500/30 shadow-lg space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 bg-emerald-500/20 text-emerald-300 text-xs font-black px-3 py-1 rounded-full border border-emerald-400/30">
                  <Database className="w-3.5 h-3.5" />
                  <span>تكامل قاعدة بيانات Supabase السحابية (Production PostgreSQL)</span>
                </div>
                <h4 className="text-base sm:text-lg font-black text-white">
                  الربط المباشر مع جداول Supabase والمزامنة اللحظية
                </h4>
                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                  تتيح المنصة العمل بنمط هجين متين: تخزين محلي إنتاجي مشفر على الخادم (.data/production-live-db.json) مع إمكانية المزامنة المباشرة مع جداول Supabase السحابية الفعلية عبر عميل @supabase/supabase-js.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fetchSupabaseLiveStatus}
                  disabled={isCheckingSupabase}
                  className="bg-white/10 hover:bg-white/20 text-white font-bold text-xs px-3.5 py-2 rounded-xl border border-white/20 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSupabase ? 'animate-spin' : ''}`} />
                  <span>{isCheckingSupabase ? 'جارٍ الفحص...' : 'فحص الاتصال'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSyncToSupabase}
                  disabled={isSyncingSupabase}
                  className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs px-4 py-2 rounded-xl shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Upload className={`w-3.5 h-3.5 ${isSyncingSupabase ? 'animate-bounce' : ''}`} />
                  <span>{isSyncingSupabase ? 'جارٍ المزامنة...' : 'مزامنة فورية إلى Supabase'}</span>
                </button>
              </div>
            </div>

            {/* Supabase Status Banner */}
            {supabaseStatus && (
              <div
                className={`p-4 rounded-2xl text-xs font-bold border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  supabaseStatus.configured
                    ? 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40'
                    : 'bg-amber-950/60 text-amber-200 border-amber-500/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full flex-shrink-0 ${
                      supabaseStatus.configured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    {supabaseStatus.configured
                      ? `متصل بسحابة Supabase (${supabaseStatus.projectHost})`
                      : 'جاهز للربط: لم يتم تعيين SUPABASE_URL ومفتاح الوصول في ملف .env بعد'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-300 font-mono">
                  {supabaseStatus.configured ? 'Service/Anon Key: Active' : 'Fallback Engine: Active (.data/production-live-db.json)'}
                </span>
              </div>
            )}

            {/* Supabase Sync Feedback */}
            {supabaseSyncMessage && (
              <div
                className={`p-3.5 rounded-2xl text-xs font-bold border ${
                  supabaseSyncMessage.type === 'success'
                    ? 'bg-emerald-900/60 text-emerald-200 border-emerald-500/50'
                    : 'bg-rose-900/60 text-rose-200 border-rose-500/50'
                }`}
              >
                {supabaseSyncMessage.text}
              </div>
            )}

            {/* Available Supabase Production Tables Badge Grid */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <span className="text-[11px] font-bold text-slate-400 block">
                الجداول الإنتاجية المهيأة بالمخطط الرسمي (11 جداول مهيأة مع سياسات RLS وفهارس مخصصة):
              </span>
              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                {[
                  'businesses',
                  'products',
                  'wallets',
                  'wallet_transactions',
                  'live_orders',
                  'live_order_items',
                  'subscribers',
                  'customer_accounts',
                  'crm_leads',
                  'security_audit_logs',
                  'data_modification_logs',
                ].map((tbl) => (
                  <span
                    key={tbl}
                    className="bg-white/10 text-emerald-300 px-2.5 py-1 rounded-lg border border-white/10"
                  >
                    {tbl}
                  </span>
                ))}
              </div>
            </div>

            {/* SQL Migration Script Download / Info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-400 border-t border-white/10">
              <span className="text-[11px]">
                ملف المخطط الكامل متوفر داخل المشروع: <code className="text-amber-300 font-mono">supabase/migrations/20261110_mantiqatix_master_production_schema.sql</code>
              </span>
              <button
                type="button"
                onClick={() => {
                  window.open('/supabase/migrations/20261110_mantiqatix_master_production_schema.sql', '_blank');
                }}
                className="text-amber-400 hover:text-amber-300 text-xs font-bold underline flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>عرض أو تنزيل ملف SQL الكامل</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 0: HYPERSCALE TELEMETRY & 100M LOAD RUNNER
         ========================================================================= */}
      {activeAdminTab === 'hyperscale_telemetry' && (
        <div className="space-y-8">
          {/* Hyperscale Header */}
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-2xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 bg-emerald-400/20 text-emerald-300 border border-emerald-400/30 text-xs font-black px-3 py-1 rounded-full mb-2">
                  <Activity className="w-3.5 h-3.5" />
                  <span>MantiqatiX Enterprise 100M • Hyperscale Observability Hub</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  مرصد القياس اللحظي واختبارات الأحمال الفائقة (100M Scale)
                </h2>
                <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-3xl leading-relaxed">
                  معمارية متطورة مصممة لاستيعاب 100 مليون حساب مسجل و25 مليون مستخدم نشط شهرياً، مع مراقبة أداء الخوادم السحابية، مجمعات اتصالات PostgreSQL، كاش Redis الموزع، ومحاكي الضغط الفائق حتى 500,000 مستخدم افتراضي.
                </p>
              </div>

              <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 text-center flex-shrink-0">
                <span className="text-[11px] text-emerald-300 font-bold block">حالة المنظومة المعمارية</span>
                <span className="text-xl font-black text-white flex items-center justify-center gap-1.5 mt-0.5">
                  <span className="w-2.5 h-2.5 bg-emerald-400 rounded-full animate-ping" />
                  <span>جاهزة للتوسع الفائق 100%</span>
                </span>
                <span className="text-[10px] text-slate-300 block mt-1">SLA: 99.95% | RTO &lt; 30m</span>
              </div>
            </div>
          </div>

          {/* 1. Live Telemetry Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">السعة التصميمية المقدرة</span>
                <Users className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">100,000,000</div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">المستخدمين النشطين (MAU)</span>
                <span className="font-black text-emerald-700">25,000,000 شهرياً</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">طلبات الشبكة بالثانية (RPS)</span>
                <Gauge className="w-5 h-5 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {telemetryMetrics.globalRPS.toLocaleString()} <span className="text-xs font-bold text-slate-400">req/s</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">ذروة الطاقة الاستيعابية</span>
                <span className="font-black text-blue-700">120,000 RPS ذروة</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">مجمع اتصالات قاعدة البيانات (Pool)</span>
                <Database className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {telemetryMetrics.dbConnectionPoolActive.toLocaleString()} <span className="text-xs font-bold text-slate-400">/ {telemetryMetrics.dbConnectionPoolMax.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">طبقة التوزيع</span>
                <span className="font-black text-indigo-700">PgBouncer Multi-Replica</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">نسبة إصابة الكاش الموزع</span>
                <Sparkles className="w-5 h-5 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {telemetryMetrics.cacheHitRatio}%
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">طبقات التخزين المؤقت</span>
                <span className="font-black text-amber-700">Edge CDN L1 + Redis L2</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">زمن الاستجابة للطلبات (Latency)</span>
                <Clock className="w-5 h-5 text-purple-600" />
              </div>
              <div className="text-xl font-black text-slate-900">
                {telemetryMetrics.latencyP50Ms}ms <span className="text-xs font-bold text-slate-400">(P50)</span> • {telemetryMetrics.latencyP95Ms}ms <span className="text-xs font-bold text-slate-400">(P95)</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">أعلى زمن للشريحة 99%</span>
                <span className="font-black text-purple-700">{telemetryMetrics.latencyP99Ms}ms (P99)</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">حاويات التطبيق (Kubernetes HPA)</span>
                <Server className="w-5 h-5 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-slate-900">
                {telemetryMetrics.activePods} Pods <span className="text-xs font-bold text-slate-400">(Active)</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                <span className="text-slate-500">نطاق التوسع التلقائي</span>
                <span className="font-black text-emerald-700">12 - 120 Pods (CPU &gt; 65%)</span>
              </div>
            </div>
          </div>

          {/* 2. Interactive Load Testing Runner */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-700 text-xs font-black px-2.5 py-0.5 rounded-full mb-1">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>محاكي ضغط الأحمال المتزامنة (Simulated Virtual Users Runner)</span>
                </div>
                <h3 className="font-black text-lg text-slate-900">
                  اختبار قدرة التحمل حتى 500,000 مستخدم متزامن في اللحظة نفسها
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  اختر حجم الضغط الافتراضي واضغط على زر التشغيل لقياس السلوك وتدفقات الكاش وتحديد الاختناقات فورياً.
                </p>
              </div>

              <button
                onClick={() => runLoadTest(selectedLoadTestVUs)}
                disabled={isLoadTesting}
                className={`px-6 py-3 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer ${
                  isLoadTesting
                    ? 'bg-slate-300 text-slate-600 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25 hover:scale-[1.02]'
                }`}
              >
                {isLoadTesting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-600" />
                    <span>جارِ إرسال وتدفق الطلبات الفائقة...</span>
                  </>
                ) : (
                  <>
                    <Activity className="w-4 h-4" />
                    <span>بدء اختبار الحمل الفائق ({selectedLoadTestVUs.toLocaleString()} VU)</span>
                  </>
                )}
              </button>
            </div>

            {/* VU Selection Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[1000, 10000, 50000, 100000, 250000, 500000].map((vus) => {
                const isSelected = selectedLoadTestVUs === vus;
                return (
                  <button
                    key={vus}
                    onClick={() => setSelectedLoadTestVUs(vus)}
                    className={`p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-emerald-500/50'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-black text-base">{vus >= 1000 ? `${vus / 1000}k` : vus}</div>
                    <div className="text-[10px] text-slate-400 font-bold mt-0.5">
                      {vus.toLocaleString()} مستخدم متزامن
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Test Results Display */}
            {lastLoadTestResult && (
              <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 border border-slate-800 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-5 h-5 text-emerald-400" />
                    <span className="font-black text-base">
                      نتائج اختبار الحمل المعتمدة: {lastLoadTestResult.virtualUsers.toLocaleString()} مستخدم افتراضي (VU)
                    </span>
                  </div>
                  <span className={`text-xs font-black px-3 py-1 rounded-full ${
                    lastLoadTestResult.degradationLevel === 'none'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : lastLoadTestResult.degradationLevel === 'degraded'
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  }`}>
                    مستوى الأداء: {
                      lastLoadTestResult.degradationLevel === 'none'
                        ? 'ممتاز (Optimal 60fps)'
                        : lastLoadTestResult.degradationLevel === 'degraded'
                        ? 'تراجع طفيف مستقر (Degraded)'
                        : 'ضغط كثيف محمي بـ Circuit Breaker'
                    }
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block">الطلبات المنفذة في الثانية</span>
                    <span className="text-xl font-black text-emerald-400 mt-1 block">
                      {lastLoadTestResult.requestsPerSecond.toLocaleString()} req/s
                    </span>
                  </div>
                  <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block">زمن استجابة P95</span>
                    <span className="text-xl font-black text-blue-400 mt-1 block">
                      {lastLoadTestResult.p95LatencyMs} ms
                    </span>
                  </div>
                  <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block">نسبة نجاح كاش Redis L2</span>
                    <span className="text-xl font-black text-amber-400 mt-1 block">
                      {lastLoadTestResult.cacheHitRatio}%
                    </span>
                  </div>
                  <div className="bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block">معدل الأخطاء (Error Rate)</span>
                    <span className={`text-xl font-black mt-1 block ${
                      lastLoadTestResult.errorRatePercent < 0.1 ? 'text-emerald-400' : 'text-amber-400'
                    }`}>
                      {lastLoadTestResult.errorRatePercent}%
                    </span>
                  </div>
                </div>

                <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-700/40 space-y-1">
                  <span className="text-xs font-black text-emerald-300 block">التوصية الهندسية وقرار التوسع:</span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lastLoadTestResult.scalingRecommendation}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 3. Enterprise Architectural Documents & Deliverables */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="font-black text-lg text-slate-900 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  <span>المخططات والوثائق الهندسية المعتمدة لمنظومة 100M</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  وثائق التصميم المعماري، خطة السعة، نموذج التكلفة، خطة الأمان، وخطة التعافي من الكوارث.
                </p>
              </div>
              <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                7 وثائق استراتيجية جاهزة
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  id: 'arch',
                  title: 'معمارية المنظومة (Architecture 100M)',
                  file: 'MANTIQATIX_100M_ARCHITECTURE.md',
                  desc: 'المونوليث الموديلار القابل للتجزئة، الخوادم عديمة الحالة، مجمع PgBouncer، والكاش متعدد الطبقات.',
                },
                {
                  id: 'capacity',
                  title: 'خطة السعة (Capacity Plan)',
                  file: 'MANTIQATIX_CAPACITY_PLAN.md',
                  desc: 'حجم بيانات PostgreSQL (571GB)، سعة Redis، 60,000 IOPS، وتوسع Pods من 12 إلى 120.',
                },
                {
                  id: 'security',
                  title: 'خطة الأمان والحماية (Security Plan)',
                  file: 'MANTIQATIX_SECURITY_PLAN.md',
                  desc: 'مبدأ Zero Trust، المصادقة بالـ OTP، صلاحيات RBAC الصارمة، وتشفير AES-256 وTLS 1.3.',
                },
                {
                  id: 'dr',
                  title: 'التعافي من الكوارث (Disaster Recovery)',
                  file: 'MANTIQATIX_DISASTER_RECOVERY.md',
                  desc: 'توافر 99.95%، RPO أقل من 5 دقائق، RTO أقل من 30 دقيقة، والتبديل التلقائي عبر المناطق السحابية.',
                },
                {
                  id: 'load_test',
                  title: 'تقرير اختبارات الأحمال (Load Test Report)',
                  file: 'MANTIQATIX_LOAD_TEST_REPORT.md',
                  desc: 'محاكاة كاملة من 1k إلى 500k مستخدم افتراضي، وتخفيف الاختناقات بواسطة قواطع الدوائر الكهربائية.',
                },
                {
                  id: 'cost',
                  title: 'نموذج التكلفة السحابية (Cost Model)',
                  file: 'MANTIQATIX_COST_MODEL.md',
                  desc: 'اقتصاديات الوحدة: 0.0013 دولار لكل مستخدم نشط شهرياً (32,500$ شهرياً عند خدمة 25M MAU).',
                },
              ].map((doc) => (
                <div
                  key={doc.id}
                  className="p-5 rounded-2xl bg-slate-50 border border-slate-200/90 hover:border-indigo-400 transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded w-fit">
                      {doc.file}
                    </div>
                    <h4 className="font-black text-sm text-slate-900">{doc.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{doc.desc}</p>
                  </div>

                  <button
                    onClick={() => setActiveDocPreview(doc.title)}
                    className="w-full bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-900 font-bold text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>استعراض ملخص الوثيقة</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 0.5: 5-TIER VERIFICATION QUEUE & MODERATION
         ========================================================================= */}
      {activeAdminTab === 'verification_queue' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 text-xs font-black px-3 py-1 rounded-full mb-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>طابور تدقيق التوثيق الشامل (5-Tier Enterprise Verification)</span>
                </div>
                <h3 className="font-black text-xl text-slate-900">
                  إدارة حالات التوثيق والاعتماد لكافة الأنشطة والخدمات
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  الأنشطة الموثقة رسمياً ترتقي تلقائياً إلى صدارة نتائج البحث ودليل المناطق في مصر. يتم الاحتفاظ بالصور وصور الأطباء والأغلفة قبل وبعد التوثيق لضمان تجربة مستخدم سلسة وموثوقة.
                </p>
              </div>

              {/* Status Filter Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'under_review', label: 'قيد التدقيق' },
                  { id: 'unverified', label: 'غير موثق' },
                  { id: 'verified', label: 'موثق رسمياً' },
                  { id: 'suspended', label: 'معلق' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setVerificationFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                      verificationFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Businesses List in Verification Queue */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              {businesses
                .filter((b) => {
                  const status = b.verificationStatus || (b.isVerified ? 'verified' : 'unverified');
                  if (verificationFilter === 'all') return true;
                  return status === verificationFilter;
                })
                .map((biz) => {
                  const status = biz.verificationStatus || (biz.isVerified ? 'verified' : 'unverified');
                  const currentNotes = auditNotesMap[biz.id] ?? biz.verificationNotes ?? '';

                  return (
                    <div
                      key={biz.id}
                      className="p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4">
                        <img
                          src={biz.logoUrl}
                          alt={biz.name}
                          className="w-14 h-14 rounded-2xl object-cover border border-slate-200 bg-slate-100 flex-shrink-0"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              'https://images.unsplash.com/photo-1509785307050-d4066910ec1e?w=240&auto=format&fit=crop&q=80';
                          }}
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-black text-sm text-slate-900">{biz.name}</h4>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              {biz.category}
                            </span>
                            {status === 'verified' && (
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>موثق رسمياً</span>
                              </span>
                            )}
                            {status === 'under_review' && (
                              <span className="bg-amber-100 text-amber-900 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-700" />
                                <span>قيد المراجعة والتدقيق</span>
                              </span>
                            )}
                            {status === 'unverified' && (
                              <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                غير موثق
                              </span>
                            )}
                            {status === 'suspended' && (
                              <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                معلق
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-2">
                            <span>{formatEgyptianLocation(biz.governorate, biz.markaz, biz.village)}</span>
                            <span>•</span>
                            <span dir="ltr">{biz.ownerWhatsApp}</span>
                          </div>
                        </div>
                      </div>

                      {/* Verification Audit Note Input & Action Buttons */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          placeholder="ملاحظات التدقيق الإداري..."
                          value={currentNotes}
                          onChange={(e) =>
                            setAuditNotesMap((prev) => ({ ...prev, [biz.id]: e.target.value }))
                          }
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium w-full sm:w-56"
                        />

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              updateBusinessVerification(biz.id, 'verified', currentNotes || 'تم التحقق من النشاط واعتماده رسمياً.')
                            }
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-3 py-2 rounded-xl transition-all cursor-pointer shadow-xs whitespace-nowrap"
                            title="اعتماد وتوثيق رسمي"
                          >
                            توثيق
                          </button>
                          <button
                            onClick={() =>
                              updateBusinessVerification(biz.id, 'under_review', currentNotes || 'قيد فحص المستندات والبيانات.')
                            }
                            className="bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                            title="وضع قيد المراجعة"
                          >
                            تدقيق
                          </button>
                          <button
                            onClick={() =>
                              updateBusinessVerification(biz.id, 'suspended', currentNotes || 'تم تعليق النشاط لمخالفة الشروط.')
                            }
                            className="bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                            title="تعليق النشاط"
                          >
                            تعليق
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Architecture Document Preview Modal */}
      {activeDocPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto text-right">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-base text-slate-900">{activeDocPreview}</h3>
              </div>
              <button
                onClick={() => setActiveDocPreview(null)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-700 space-y-2 leading-relaxed">
              <p className="font-bold text-slate-900">
                هذه الوثيقة محفوظة بالكامل كملف مستقل في مستودع المنظومة وتم إنشاؤها وفق أعلى معايير Enterprise 100M:
              </p>
              <ul className="list-disc list-inside space-y-1.5 text-slate-600">
                <li>استيعاب 100 مليون مستخدم مسجل و25 مليون مستخدم نشط شهرياً (MAU).</li>
                <li>توزيع أفقي عديم الحالة (Stateless Pods) وتوسع تلقائي عبر Kubernetes HPA.</li>
                <li>مجمع اتصالات PostgreSQL عالي الأداء مع نسخ قراءة متماثلة وحماية PgBouncer.</li>
                <li>كاش متعدد المستويات (Edge Cloudflare + Redis Cluster L2) بنسبة إصابة 98.4%.</li>
                <li>محرك بحث باللغة العربية مع معالجة الألف والتاء المربوطة والتجريد من التشكيل.</li>
                <li>توجيه طلبات الواتساب مباشرة لصاحب النشاط، وخدمة العملاء على 201010171770.</li>
              </ul>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setActiveDocPreview(null)}
                className="bg-slate-900 text-white font-black text-xs px-5 py-2.5 rounded-xl cursor-pointer"
              >
                تمت المراجعة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: ADD SUBSCRIBER
         ========================================================================= */}
      {isSubModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">تعيين مشترك وتحديد كلمة المرور</h3>
              <button
                onClick={() => setIsSubModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>

            <form onSubmit={handleAddSubscriber} className="space-y-3">
              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  الاسم الكامل للمشترك <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="مثال: أحمد محمود عبد الفتاح"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  البريد الإلكتروني <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  placeholder="ahmed@example.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-right"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  اسم المستخدم لتسجيل الدخول (اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={subUsername}
                  onChange={(e) => setSubUsername(e.target.value)}
                  placeholder="مثال: ahmed_store"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-right"
                />
              </div>

              {/* Password field set directly by Admin */}
              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-black text-amber-950">
                    كلمة المرور المحددة من الإدارة <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-200/80 px-2 py-0.5 rounded-lg cursor-pointer"
                  >
                    توليد كلمة مرور عشوائية
                  </button>
                </div>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={subPassword}
                  onChange={(e) => setSubPassword(e.target.value)}
                  placeholder="اكتب الباسورد هنا..."
                  className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 text-right"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black text-slate-700 mb-1">
                    النشاط التجاري المخصص له
                  </label>
                  <select
                    value={subBizId}
                    onChange={(e) => setSubBizId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    {businesses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-700 mb-1">
                    رقم الجوال
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={subPhone}
                    onChange={(e) => setSubPhone(e.target.value)}
                    placeholder="+201000000000"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-right"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSubModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  تعيين المشترك وتفعيل الحساب فوراً
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: ADD BUSINESS
         ========================================================================= */}
      {isBizModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">إضافة نشاط تجاري جديد على MantiqatiX</h3>
              <button
                onClick={() => setIsBizModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>

            <form onSubmit={handleAddBusiness} className="space-y-3">
              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  اسم النشاط التجاري <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newBizName}
                  onChange={(e) => setNewBizName(e.target.value)}
                  placeholder="مثال: مطعم شواية الديرة أو سوبرماركت الفلاح"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black text-slate-700 mb-1">
                    التصنيف التجاري للنشاط
                  </label>
                  <select
                    value={newBizCategory}
                    onChange={(e) => {
                      setNewBizCategory(e.target.value);
                      const matched = categories.find((c) => c.name === e.target.value);
                      if (matched) setNewBizFunctionalGroup(matched.functionalGroupId);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-700 mb-1">
                    المجموعة الوظيفية المخصصة
                  </label>
                  <select
                    value={newBizFunctionalGroup}
                    onChange={(e) => setNewBizFunctionalGroup(e.target.value as FunctionalGroupId)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {functionalGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  رقم الواتساب الخاص بصاحب النشاط (لاستقبال الطلبات)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={newBizOwnerWhatsApp}
                  onChange={(e) => setNewBizOwnerWhatsApp(e.target.value)}
                  placeholder="+201012345678"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-right"
                />
              </div>

              {/* Egyptian Location Breakdown */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <span className="block text-[11px] font-black text-slate-800 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  <span>تحديد مكان النشاط (قرية أو مركز أو محافظة في مصر):</span>
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">المحافظة</label>
                    <input
                      type="text"
                      required
                      value={newBizGov}
                      onChange={(e) => setNewBizGov(e.target.value)}
                      placeholder="مثال: الدقهلية"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">المركز / القسم</label>
                    <input
                      type="text"
                      required
                      value={newBizMarkaz}
                      onChange={(e) => setNewBizMarkaz(e.target.value)}
                      placeholder="مثال: المنصورة"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">القرية / الحي</label>
                    <input
                      type="text"
                      required
                      value={newBizVillage}
                      onChange={(e) => setNewBizVillage(e.target.value)}
                      placeholder="مثال: ميت علي"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">العنوان التفصيلي / الشارع</label>
                  <input
                    type="text"
                    value={newBizAddress}
                    onChange={(e) => setNewBizAddress(e.target.value)}
                    placeholder="شارع المشاية السفلية"
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Secret Admin Billing & Commission */}
              <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200/80 space-y-2">
                <span className="block text-[11px] font-black text-amber-950 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-600" />
                  <span>نظام العمولة والسداد (إدارة فقط - ولا يراه صاحب النشاط):</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-amber-900 mb-0.5">
                      عمولة كل طلب (ج.م)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={newBizCommission}
                      onChange={(e) => setNewBizCommission(parseFloat(e.target.value) || 0.01)}
                      className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-black text-amber-950"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-amber-900 mb-0.5">
                      يوم السداد الشهري (1 - 31)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      required
                      value={newBizDueDay}
                      onChange={(e) => setNewBizDueDay(parseInt(e.target.value) || 1)}
                      className="w-full bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-black text-amber-950"
                    />
                  </div>
                </div>
              </div>

              {/* Paymob Electronic Payment Configuration for New Business */}
              <div className="p-3 bg-blue-50/80 rounded-2xl border border-blue-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-blue-950 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                    <span>بوابة PAYMOB الإلكترونية (تحددها الإدارة):</span>
                  </span>
                  <label className="flex items-center gap-1 text-[11px] font-bold text-blue-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newBizPaymobEnabled}
                      onChange={(e) => setNewBizPaymobEnabled(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span>تفعيل وسيلة Paymob</span>
                  </label>
                </div>

                {newBizPaymobEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-blue-900 mb-0.5">
                        نسبة تكلفة الدفع (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        value={newBizPaymobFeePercentage}
                        onChange={(e) => setNewBizPaymobFeePercentage(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-blue-900 mb-0.5">
                        مبلغ إضافي ثابت (ج.م)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={newBizPaymobFeeFixed}
                        onChange={(e) => setNewBizPaymobFeeFixed(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white border border-blue-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBizModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  إضافة النشاط التجاري
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: ADD NEW CATEGORY
         ========================================================================= */}
      {isNewCatModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-base text-slate-900">إضافة تصنيف تجاري جديد</h3>
              <button
                onClick={() => setIsNewCatModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  اسم التصنيف التجاري <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="مثال: مخابز وحلويات أو عيادات أسنان"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  المجموعة الوظيفية التي ينتمي إليها <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value as FunctionalGroupId)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  {functionalGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.englishName})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  سيتم تمكين الخصائص والموديلات التخصصية لهذا القطاع تلقائياً على هذا التصنيف.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-1">
                  وصف مختصر للتصنيف
                </label>
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="مثال: يختص بالوجبات والمشروبات الجاهزة"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewCatModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md cursor-pointer"
                >
                  حفظ التصنيف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: PAYMOB CONFIGURATION PER BUSINESS (Admin Controlled)
         ========================================================================= */}
      {selectedPaymobBiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 p-6 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="bg-white text-blue-900 font-black text-xs px-2.5 py-0.5 rounded shadow-xs tracking-wider">
                    PAYMOB
                  </span>
                  <span className="bg-blue-600/60 text-blue-100 text-[10px] font-bold px-2 py-0.5 rounded border border-white/20">
                    محدد حصراً من الإدارة
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPaymobBiz(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <h3 className="font-black text-lg text-white mt-3">
                تحديد وسيلة سداد PAYMOB وتكلفتها لنشاط: {selectedPaymobBiz.name}
              </h3>
              <p className="text-xs text-blue-200 mt-1 leading-relaxed">
                يتم تحديد وسيلة الاستخدام وقنواتها ونسبة التكلفة المضافة حصراً من قِبل إدارة MantiqatiX لكل نشاط على حدة.
              </p>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSavePaymobConfig} className="p-6 space-y-5 text-right">
              {paymobSaveSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <span>تم حفظ وتطبيق إعدادات وسيلة سداد Paymob لهذا النشاط بنجاح!</span>
                </div>
              )}

              {/* Toggle Enable/Disable Paymob for this business */}
              <div className="p-4 rounded-2xl border transition-colors flex items-center justify-between bg-slate-50 border-slate-200">
                <div>
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <span>تفعيل وسيلة السداد عبر PAYMOB لهذا النشاط</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    عند التفعيل، ستظهر وسيلة الدفع الإلكتروني بي موب في سلة المشتريات لزبائن هذا النشاط.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymobEnabled}
                    onChange={(e) => setPaymobEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {paymobEnabled && (
                <div className="space-y-5 animate-in fade-in duration-200">
                  {/* Fee Calculation Method */}
                  <div className="space-y-2">
                    <label className="block text-xs font-black text-slate-800">
                      نموذج احتساب تكلفة الدفع الإلكتروني (تضاف لإجمالي الفاتورة للعميل):
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <label
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          paymobFeeType === 'percentage_plus_fixed'
                            ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold shadow-xs ring-1 ring-blue-600/30'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="radio"
                          name="feeType"
                          value="percentage_plus_fixed"
                          checked={paymobFeeType === 'percentage_plus_fixed'}
                          onChange={() => setPaymobFeeType('percentage_plus_fixed')}
                          className="sr-only"
                        />
                        <div className="font-extrabold text-xs">نسبة + مبلغ ثابت</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">النموذج الشائع في مصر (2.75% + 3 ج.م)</div>
                      </label>

                      <label
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          paymobFeeType === 'percentage'
                            ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold shadow-xs ring-1 ring-blue-600/30'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="radio"
                          name="feeType"
                          value="percentage"
                          checked={paymobFeeType === 'percentage'}
                          onChange={() => setPaymobFeeType('percentage')}
                          className="sr-only"
                        />
                        <div className="font-extrabold text-xs">نسبة مئوية فقط</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">تعتمد كلياً على قيمة السلة</div>
                      </label>

                      <label
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          paymobFeeType === 'fixed'
                            ? 'bg-blue-50 border-blue-600 text-blue-950 font-bold shadow-xs ring-1 ring-blue-600/30'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="radio"
                          name="feeType"
                          value="fixed"
                          checked={paymobFeeType === 'fixed'}
                          onChange={() => setPaymobFeeType('fixed')}
                          className="sr-only"
                        />
                        <div className="font-extrabold text-xs">مبلغ ثابت فقط</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">قيمة مقطوعة لكل معاملة</div>
                      </label>
                    </div>
                  </div>

                  {/* Fee Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/80 p-4 rounded-2xl border border-slate-200">
                    {(paymobFeeType === 'percentage' || paymobFeeType === 'percentage_plus_fixed') && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          نسبة تكلفة الدفع (%) <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            required
                            value={paymobFeePercentage}
                            onChange={(e) => setPaymobFeePercentage(parseFloat(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-black text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                          />
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            %
                          </span>
                        </div>
                      </div>
                    )}

                    {(paymobFeeType === 'fixed' || paymobFeeType === 'percentage_plus_fixed') && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          المبلغ الثابت المضاف (ج.م) <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            required
                            value={paymobFeeFixed}
                            onChange={(e) => setPaymobFeeFixed(parseFloat(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-black text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                          />
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            ج.م
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Preset Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-500 ml-1">إعدادات سريعة:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymobFeeType('percentage_plus_fixed');
                        setPaymobFeePercentage(2.75);
                        setPaymobFeeFixed(3.0);
                      }}
                      className="text-[10.5px] bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      القياسي لمصر (2.75% + 3.00 ج.م)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymobFeeType('percentage');
                        setPaymobFeePercentage(2.5);
                        setPaymobFeeFixed(0);
                      }}
                      className="text-[10.5px] bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      2.5% فقط
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymobFeeType('fixed');
                        setPaymobFeePercentage(0);
                        setPaymobFeeFixed(5.0);
                      }}
                      className="text-[10.5px] bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      5.00 ج.م ثابتة فقط
                    </button>
                  </div>

                  {/* Live Simulation Card */}
                  {(() => {
                    const sim100 = calculatePaymobFee(100, {
                      enabled: true,
                      feeType: paymobFeeType,
                      feePercentage: Number(paymobFeePercentage) || 0,
                      feeFixed: Number(paymobFeeFixed) || 0,
                      acceptedChannels: paymobAcceptedChannels,
                    });
                    const sim500 = calculatePaymobFee(500, {
                      enabled: true,
                      feeType: paymobFeeType,
                      feePercentage: Number(paymobFeePercentage) || 0,
                      feeFixed: Number(paymobFeeFixed) || 0,
                      acceptedChannels: paymobAcceptedChannels,
                    });

                    return (
                      <div className="p-3 bg-amber-50/70 rounded-2xl border border-amber-200/80 text-xs space-y-1.5">
                        <div className="font-extrabold text-amber-950 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-600" />
                          <span>معاينة فورية لتكلفة الدفع المضافة لطلب العميل:</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                          <div className="bg-white p-2 rounded-xl border border-amber-200">
                            <span className="text-slate-500 block">طلب بقيمة 100 ج.م:</span>
                            <span className="font-bold text-amber-900">
                              رسوم Paymob: +{sim100.fee.toFixed(2)} ج.م
                            </span>
                            <div className="font-black text-slate-900 text-xs mt-0.5">
                              الإجمالي: {sim100.totalWithFee.toFixed(2)} ج.م
                            </div>
                          </div>

                          <div className="bg-white p-2 rounded-xl border border-amber-200">
                            <span className="text-slate-500 block">طلب بقيمة 500 ج.م:</span>
                            <span className="font-bold text-amber-900">
                              رسوم Paymob: +{sim500.fee.toFixed(2)} ج.م
                            </span>
                            <div className="font-black text-slate-900 text-xs mt-0.5">
                              الإجمالي: {sim500.totalWithFee.toFixed(2)} ج.م
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Accepted Channels Checkboxes */}
                  <div className="space-y-2">
                    <label className="block text-xs font-black text-slate-800">
                      قنوات الدفع المسموح بها لهذا النشاط عبر Paymob:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <label className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-2 cursor-pointer hover:bg-slate-100">
                        <input
                          type="checkbox"
                          checked={paymobAcceptedChannels.includes('card')}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPaymobAcceptedChannels((prev) => [...prev, 'card']);
                            } else {
                              setPaymobAcceptedChannels((prev) => prev.filter((c) => c !== 'card'));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                            <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                            <span>بطاقات ميزة وفيزا</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block">Meeza, Visa, MC</span>
                        </div>
                      </label>

                      <label className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-2 cursor-pointer hover:bg-slate-100">
                        <input
                          type="checkbox"
                          checked={paymobAcceptedChannels.includes('wallet')}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPaymobAcceptedChannels((prev) => [...prev, 'wallet']);
                            } else {
                              setPaymobAcceptedChannels((prev) => prev.filter((c) => c !== 'wallet'));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                            <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                            <span>محافظ الكاش الذكية</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block">فودافون/أورنج/اتصالات/وي</span>
                        </div>
                      </label>

                      <label className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-2 cursor-pointer hover:bg-slate-100">
                        <input
                          type="checkbox"
                          checked={paymobAcceptedChannels.includes('kiosk')}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setPaymobAcceptedChannels((prev) => [...prev, 'kiosk']);
                            } else {
                              setPaymobAcceptedChannels((prev) => prev.filter((c) => c !== 'kiosk'));
                            }
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1">
                            <QrCode className="w-3.5 h-3.5 text-amber-600" />
                            <span>أمان ومصاري</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block">كود سداد بمنافذ مصر</span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Merchant Key & Integration ID Notes */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <span className="text-[11px] font-black text-slate-700 block">
                      بيانات الربط مع حساب النشاط في Paymob (اختياري / معرفات الربط):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Integration ID (بطاقات ميزة / فيزا)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="مثال: 458129"
                          value={paymobIntegrationIdCard}
                          onChange={(e) => setPaymobIntegrationIdCard(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Integration ID (محافظ كاش)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="مثال: 458130"
                          value={paymobIntegrationIdWallet}
                          onChange={(e) => setPaymobIntegrationIdWallet(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                        ملاحظة للعميل تظهر أسفل وسيلة Paymob في السلة (اختياري)
                      </label>
                      <input
                        type="text"
                        placeholder="مثال: متاح الدفع ببطاقات ميزة البنكية ومحافظ فودافون كاش لسرعة استلام طلبك."
                        value={paymobNotesForCustomer}
                        onChange={(e) => setPaymobNotesForCustomer(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Submit / Cancel Footer */}
              <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedPaymobBiz(null)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-xs font-black bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-600/25 flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>حفظ وتطبيق إعدادات Paymob للنشاط</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isTargetLeadsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md p-4 sm:p-6 overflow-y-auto flex items-center justify-center animate-in fade-in duration-200">
          <div className="max-w-4xl w-full my-auto">
            <AdminTargetLeadsNotifier onClose={() => setIsTargetLeadsOpen(false)} />
          </div>
        </div>
      )}

      {/* Free Admin Grant Modal */}
      {isGrantModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md p-4 sm:p-6 overflow-y-auto flex items-center justify-center animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-right dir-rtl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                <span>منح باقة مجانية بواسطة الإدارة (مع توثيق السجل)</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsGrantModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl cursor-pointer"
              >
                ✕
              </button>
            </div>

            {grantToastMsg && (
              <div className="p-3 bg-emerald-50 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-200">
                {grantToastMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const log = grantFreeAdminSubscription({
                  businessId: grantTargetBizId || businesses[0]?.id || '',
                  grantedTier: grantTier,
                  grantedBy: grantAdminName || 'الإدارة العامة (MantiqatiX)',
                  reason: grantReason,
                });
                setGrantToastMsg(`تم منح باقة (${log.grantedTier}) بنجاح وتوثيق العملية بالسجل! 🎉`);
                setTimeout(() => {
                  setGrantToastMsg('');
                  setIsGrantModalOpen(false);
                }, 2000);
              }}
              className="space-y-4 text-xs font-bold text-slate-800"
            >
              <div>
                <label className="block mb-1 font-black">اختيار النشاط المستفيد:</label>
                <select
                  value={grantTargetBizId}
                  onChange={(e) => setGrantTargetBizId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold cursor-pointer"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.category} - {b.governorate})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1 font-black">الباقة الممنوحة مجاناً (خصم 100%):</label>
                <select
                  value={grantTier}
                  onChange={(e) => setGrantTier(e.target.value as SubscriptionPlanTier)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold cursor-pointer"
                >
                  <option value="starter">الباقة الاقتصادية 100 ج.م (تكون 0 ج.م)</option>
                  <option value="regular">باقة التشغيل Pro 500 ج.م (تكون 0 ج.م)</option>
                  <option value="advanced">الباقة المتقدمة الشاملة VIP 1,000 ج.م (تكون 0 ج.م)</option>
                </select>
              </div>

              <div>
                <label className="block mb-1 font-black">اسم منفذ المنح (بواسطة):</label>
                <input
                  type="text"
                  value={grantAdminName}
                  onChange={(e) => setGrantAdminName(e.target.value)}
                  placeholder="الإدارة العامة / المدير الإقليمي"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block mb-1 font-black">سبب المنح / الملاحظات:</label>
                <textarea
                  rows={2}
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="منحة افتتاحية استثنائية لدعم النشاط..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsGrantModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-purple-600 hover:bg-purple-700 text-white font-black text-xs px-5 py-2.5 rounded-xl shadow-md cursor-pointer"
                >
                  تأكيد المنح وتوثيق السجل 🎁
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {quickActionCommissionBiz && (
        <AdminQuickActionModal
          business={quickActionCommissionBiz}
          initialAction="commission"
          onClose={() => setQuickActionCommissionBiz(null)}
        />
      )}
    </div>
  );
};
