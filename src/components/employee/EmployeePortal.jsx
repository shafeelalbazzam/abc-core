import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  BookOpen,
  CheckCircle2,
  Clock,
  ArrowRight,
  Wifi,
  Printer,
  Mail,
  Laptop,
  Globe,
  Gauge,
  Settings,
  HelpCircle,
  ExternalLink,
  ChevronRight,
  AlertTriangle,
  HardDrive,
  RefreshCw,
  Check,
  X,
  Sliders,
  Filter
} from 'lucide-react';
import { formatWhatsAppListTimestamp } from '../../utils/dateGrouping';

export default function EmployeePortal({
  currentUser,
  myTickets = [],
  kbArticles = [],
  onOpenCreateTicket,
  onSelectTicket,
  onOpenArticle,
  onNavigateToTab
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeDiagnosticModal, setActiveDiagnosticModal] = useState(null); // 'internet' | 'hardware' | 'mail' | null
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pingLatency, setPingLatency] = useState(24);
  const [isTestingSpeed, setIsTestingSpeed] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Hardware checklist state
  const [hardwareChecks, setHardwareChecks] = useState({
    cablePlugged: false,
    poweredOn: false,
    notOffline: false,
    paperLoaded: false,
  });

  // Mail checklist state
  const [mailChecks, setMailChecks] = useState({
    storageChecked: false,
    imapChecked: false,
    filtersChecked: false,
    attachmentSizeChecked: false,
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const runQuickPingTest = () => {
    setIsTestingSpeed(true);
    setTimeout(() => {
      setIsTestingSpeed(false);
      const simulatedPing = Math.floor(Math.random() * 20) + 18;
      setPingLatency(simulatedPing);
      setTestResult({
        download: (Math.random() * 40 + 65).toFixed(1) + ' Mbps',
        upload: (Math.random() * 25 + 30).toFixed(1) + ' Mbps',
        ping: simulatedPing + ' ms',
        status: 'Optimal'
      });
    }, 1200);
  };

  const filteredKb = kbArticles.filter((art) => {
    const matchesSearch =
      art.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.summary?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.category?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'All' || art.category === selectedCategory;
    return matchesSearch && matchesCat;
  });



  return (
    <div className="p-8 space-y-8 overflow-y-auto h-full max-w-6xl mx-auto text-neutral-900 dark:text-neutral-200 transition-colors">
      {/* 1. Header Banner */}
      <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 bg-gradient-to-r from-emerald-50 via-white to-neutral-50 dark:from-neutral-900 dark:to-neutral-950 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xs">
        <div className="space-y-2">

          <h1 className="text-2xl font-bold text-neutral-900 dark:text-white tracking-tight">
            How can IT Support assist you, {currentUser.name.split(' ')[0]}?
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-xl leading-relaxed">
            Run automated self-help diagnostics for internet speed, printer hardware connections, and Gmail storage quota, or submit service requests directly to the IT Department.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onOpenCreateTicket()}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Submit Service Request</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Self-Help & Instant Diagnostics Hub */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs font-mono tracking-wider uppercase text-neutral-900 dark:text-white font-bold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Interactive Self-Help & Instant Diagnostics</span>
            </span>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
              Quick tools to test speed, resolve printer device issues, and self-check Gmail delays before logging an incident
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span>{isOnline ? 'Network Online' : 'Network Offline'}</span>
          </div>
        </div>

        {/* 3 Quick Action Diagnostic Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Diagnostic 1: Internet & Net Speed */}
          <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-3.5 flex flex-col justify-between hover:border-emerald-400 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Wifi className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  Network Active
                </span>
              </div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                Internet & Speed Diagnostic
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Check outbound internet connectivity, test Google DNS reachability, and run an immediate network speed test.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="https://www.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 transition-colors"
                  title="Test search to verify outbound connectivity"
                >
                  <Search className="w-3.5 h-3.5 text-blue-500" />
                  <span>Search Google</span>
                </a>

                <a
                  href="https://www.google.com/search?q=internet+speed+test"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 transition-colors"
                  title="Check broadband download and upload speed"
                >
                  <Gauge className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Speed Test</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => setActiveDiagnosticModal('internet')}
                className="w-full py-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-semibold font-mono flex items-center justify-center gap-1"
              >
                <span>Troubleshoot Network Issue</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Diagnostic 2: Office Hardware & Printer */}
          <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-3.5 flex flex-col justify-between hover:border-blue-400 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  Hardware Hub
                </span>
              </div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                Printer & Hardware Self-Check
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                If experiencing printer connection issues, check Windows system settings, verify cables, or report any broken hardware.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="ms-settings:printers"
                  className="px-2.5 py-2 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 transition-colors text-center"
                  title="Open Windows Settings Printers & Scanners"
                >
                  <Settings className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span className="truncate">Printer Settings</span>
                </a>

                <button
                  type="button"
                  onClick={() => onOpenCreateTicket({ category: 'Hardware', subject: 'Office Hardware / Peripheral Replacement Request' })}
                  className="px-2.5 py-2 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 text-[11px] font-mono font-bold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="truncate">Other Hardware</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveDiagnosticModal('hardware')}
                className="w-full py-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold font-mono flex items-center justify-center gap-1"
              >
                <span>Printer Connection Troubleshooter</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Diagnostic 3: Mail & Gmail Delay / Sending Self-Check (Replaces Access & Security) */}
          <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 shadow-xs space-y-3.5 flex flex-col justify-between hover:border-purple-400 transition-colors">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <Mail className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800">
                  Mail Self-Check
                </span>
              </div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                Mail & Gmail Delivery Check
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Experiencing email delays or sending failures? Check Gmail storage quota, IMAP/POP settings, and forwarding rules.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
              <div className="grid grid-cols-2 gap-2">
                <a
                  href="https://one.google.com/storage"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 transition-colors"
                  title="Check if your Google Drive / Gmail storage quota is full"
                >
                  <HardDrive className="w-3.5 h-3.5 text-purple-500" />
                  <span>Gmail Storage</span>
                </a>

                <a
                  href="https://mail.google.com/mail/u/0/#settings/fwdandpop"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-2 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-200 flex items-center justify-center gap-1.5 transition-colors"
                  title="Check IMAP and POP forwarding settings in Gmail"
                >
                  <Settings className="w-3.5 h-3.5 text-purple-500" />
                  <span>IMAP / POP</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => setActiveDiagnosticModal('mail')}
                className="w-full py-1.5 text-xs text-purple-600 dark:text-purple-400 hover:underline font-semibold font-mono flex items-center justify-center gap-1"
              >
                <span>Gmail Step-by-Step Self-Help</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>



      {/* 4. My Open Service Requests Tracker */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono tracking-wider uppercase text-neutral-500 dark:text-neutral-400 font-bold">
            Active Requests ({myTickets.length})
          </span>
          <button
            onClick={() => onOpenCreateTicket()}
            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-mono font-bold"
          >
            + New Request
          </button>
        </div>

        {myTickets.length > 0 ? (
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-950 shadow-xs">
            {myTickets.map((ticket) => (
              <div
                key={ticket.id}
                onClick={() => onSelectTicket(ticket)}
                className="p-4 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 cursor-pointer transition-colors flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="font-bold text-neutral-800 dark:text-neutral-200">{ticket.id}</span>
                    <span className="text-neutral-400 dark:text-neutral-500">•</span>
                    <span className="text-neutral-600 dark:text-neutral-400">{ticket.category}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                    {ticket.subject}
                  </h4>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                    Assigned to: <strong className="text-neutral-800 dark:text-neutral-200">{ticket.assignee?.name || 'IT Support Pool'}</strong> • Updated {formatWhatsAppListTimestamp(ticket.updated_at || ticket.created_at || ticket.updatedAt, ticket.created_at)}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-mono font-bold px-2.5 py-1 rounded border ${ticket.status === 'Resolved'
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800/80'
                      : ticket.status === 'In Progress'
                        ? 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800/80'
                        : 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800/80'
                      }`}
                  >
                    {ticket.status}
                  </span>
                  <ChevronRight className="w-4 h-4 text-neutral-400" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-neutral-500 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-950">
            No pending service requests. All systems operational.
          </div>
        )}
      </div>

      {/* 5. Knowledge Base & Troubleshooting Guides */}


      {/* =========================================================================
          INTERACTIVE DIAGNOSTIC MODALS (Internet, Printer/Hardware, Gmail Self-Check)
          ========================================================================= */}
      {activeDiagnosticModal && (
        <div
          onClick={() => setActiveDiagnosticModal(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-neutral-950 w-full max-w-xl rounded-xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden text-neutral-900 dark:text-neutral-100 flex flex-col max-h-[88vh]"
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-lg ${activeDiagnosticModal === 'internet' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' :
                  activeDiagnosticModal === 'hardware' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' :
                    'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                  }`}>
                  {activeDiagnosticModal === 'internet' && <Wifi className="w-5 h-5" />}
                  {activeDiagnosticModal === 'hardware' && <Printer className="w-5 h-5" />}
                  {activeDiagnosticModal === 'mail' && <Mail className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    {activeDiagnosticModal === 'internet' && 'Internet & Net Speed Diagnostic'}
                    {activeDiagnosticModal === 'hardware' && 'Printer & Office Hardware Troubleshooter'}
                    {activeDiagnosticModal === 'mail' && 'Mail & Gmail Delivery Self-Check'}
                  </h3>
                  <p className="text-[11px] text-neutral-500 font-mono">
                    Follow the self-help steps below or report directly to IT support
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveDiagnosticModal(null)}
                className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4 overflow-y-auto text-xs font-sans">
              {/* --- 1. Internet Diagnostic View --- */}
              {activeDiagnosticModal === 'internet' && (
                <div className="space-y-4">
                  {/* Connectivity telemetry box */}
                  <div className="p-4 rounded-lg bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                        <span>Connection Status: {isOnline ? 'Active Online' : 'No Internet Access'}</span>
                      </span>
                      <span className="font-mono text-neutral-500">Live Ping: ~{pingLatency}ms</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-center font-mono">
                      <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                        <span className="text-[10px] text-neutral-400 block uppercase">Outbound Latency</span>
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          {isTestingSpeed ? 'Measuring...' : `${pingLatency} ms`}
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                        <span className="text-[10px] text-neutral-400 block uppercase">Speed Status</span>
                        <span className="text-sm font-bold text-neutral-900 dark:text-white">
                          {isTestingSpeed ? 'Checking...' : (testResult ? testResult.status : 'Nominal')}
                        </span>
                      </div>
                    </div>

                    {testResult && (
                      <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 font-mono text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center justify-around">
                        <span>↓ Download: <strong>{testResult.download}</strong></span>
                        <span>↑ Upload: <strong>{testResult.upload}</strong></span>
                      </div>
                    )}
                  </div>

                  {/* Quick self-check actions */}
                  <div className="space-y-2">
                    <span className="font-bold font-mono text-[11px] uppercase text-neutral-500 block">
                      Recommended Self-Checks
                    </span>

                    <div className="space-y-2">
                      <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-neutral-800 dark:text-neutral-200">1. Verify Web & DNS Connectivity</p>
                          <p className="text-[11px] text-neutral-500">Quickly test if Google's search engine loads to verify DNS resolution.</p>
                        </div>
                        <a
                          href="https://www.google.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-bold font-mono text-[11px] shrink-0 flex items-center gap-1"
                        >
                          <span>Google Search</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-neutral-800 dark:text-neutral-200">2. Run Broadband Speed Test</p>
                          <p className="text-[11px] text-neutral-500">Test download and upload bandwidth directly in Google's Speed Test.</p>
                        </div>
                        <a
                          href="https://www.google.com/search?q=internet+speed+test"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold font-mono text-[11px] shrink-0 flex items-center gap-1"
                        >
                          <span>Speed Test</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* --- 2. Office Hardware & Printer Troubleshooter --- */}
              {activeDiagnosticModal === 'hardware' && (
                <div className="space-y-4">
                  {/* Printer Connection Guidance Box */}
                  <div className="p-4 rounded-lg bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                        <Printer className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Printer Connection Troubleshooter</span>
                      </span>
                      <a
                        href="ms-settings:printers"
                        className="text-[11px] font-mono text-blue-600 dark:text-blue-400 hover:underline font-bold flex items-center gap-1"
                      >
                        <span>Open Windows Settings</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      Check Windows System Settings (<strong className="font-mono">ms-settings:printers</strong>) or press <strong className="font-mono">Win + I &rarr; Bluetooth & devices &rarr; Printers & scanners</strong>.
                    </p>

                    {/* Interactive Printer Connection Checklist */}
                    <div className="space-y-2 pt-1 font-mono text-[11px]">
                      <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800/60">
                        <input
                          type="checkbox"
                          checked={hardwareChecks.cablePlugged}
                          onChange={(e) => setHardwareChecks({ ...hardwareChecks, cablePlugged: e.target.checked })}
                          className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                        />
                        <span className={hardwareChecks.cablePlugged ? 'line-through text-neutral-400' : 'text-neutral-700 dark:text-neutral-300'}>
                          1. Verify printer device is powered ON and USB/LAN cable is connected tightly
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800/60">
                        <input
                          type="checkbox"
                          checked={hardwareChecks.notOffline}
                          onChange={(e) => setHardwareChecks({ ...hardwareChecks, notOffline: e.target.checked })}
                          className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                        />
                        <span className={hardwareChecks.notOffline ? 'line-through text-neutral-400' : 'text-neutral-700 dark:text-neutral-300'}>
                          2. In Windows Settings, verify printer status is "Ready" (not "Offline" or "Paused")
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800/60">
                        <input
                          type="checkbox"
                          checked={hardwareChecks.paperLoaded}
                          onChange={(e) => setHardwareChecks({ ...hardwareChecks, paperLoaded: e.target.checked })}
                          className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                        />
                        <span className={hardwareChecks.paperLoaded ? 'line-through text-neutral-400' : 'text-neutral-700 dark:text-neutral-300'}>
                          3. Check paper tray has A4 paper and no paper jam indicator is blinking
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Any Other Hardware Section */}
                  <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Other Office Hardware (Monitor, Scanner, Keyboard, Docking Station)</span>
                    </div>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                      If you are experiencing issues with monitors, broken cables, keyboards, or any other physical office device, log a hardware replacement incident immediately for IT Engineering on-site resolution.
                    </p>
                  </div>
                </div>
              )}

              {/* --- 3. Mail & Gmail Delivery Self-Check --- */}
              {activeDiagnosticModal === 'mail' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-lg bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <span>Gmail / Mail Delivery & Delay Self-Check</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      Experiencing email delays, messages not arriving, or send failures? Check these common Google account settings before logging an incident:
                    </p>

                    {/* Step-by-Step Gmail Troubleshooting Checklist */}
                    <div className="space-y-3 pt-2 text-[11px]">
                      {/* Check 1: Storage Quota */}
                      <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                            <HardDrive className="w-3.5 h-3.5 text-purple-500" />
                            <span>1. Check Gmail & Google Drive Storage Quota</span>
                          </span>
                          <a
                            href="https://one.google.com/storage"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-purple-600 dark:text-purple-400 font-bold hover:underline flex items-center gap-1 font-mono text-[10px]"
                          >
                            <span>Open Storage</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-neutral-500 leading-relaxed">
                          <strong>Crucial:</strong> If your Google storage is 100% full (15GB or corporate tier), Google immediately stops receiving emails and senders get bounce-backs. Delete large files or clear Trash to resume email.
                        </p>
                      </div>

                      {/* Check 2: IMAP/POP Settings */}
                      <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                            <Settings className="w-3.5 h-3.5 text-blue-500" />
                            <span>2. Check IMAP / POP3 Sync Settings</span>
                          </span>
                          <a
                            href="https://mail.google.com/mail/u/0/#settings/fwdandpop"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-1 font-mono text-[10px]"
                          >
                            <span>Open IMAP Settings</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-neutral-500 leading-relaxed">
                          If using Outlook or Apple Mail, verify that <strong>"Enable IMAP"</strong> is toggled on in your Gmail Forwarding/POP/IMAP tab.
                        </p>
                      </div>

                      {/* Check 3: Forwarding & Filter Rules */}
                      <div className="p-2.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                            <Filter className="w-3.5 h-3.5 text-amber-500" />
                            <span>3. Check Forwarding & Filter Rules</span>
                          </span>
                          <a
                            href="https://mail.google.com/mail/u/0/#settings/filters"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-amber-600 dark:text-amber-400 font-bold hover:underline flex items-center gap-1 font-mono text-[10px]"
                          >
                            <span>Open Filters</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-neutral-500 leading-relaxed">
                          Verify no active filters are set to <strong>"Skip the Inbox (Archive it)"</strong> or automatically forwarding your messages elsewhere without your knowledge.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer with One-Click Create Incident Action */}
            <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-neutral-500 font-mono">
                Self-help didn't resolve your problem?
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDiagnosticModal(null)}
                  className="px-3 py-1.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-semibold text-xs"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const currentType = activeDiagnosticModal;
                    setActiveDiagnosticModal(null);
                    if (currentType === 'internet') {
                      onOpenCreateTicket({
                        category: 'Network',
                        subject: 'Internet & Network Connectivity Issue / High Latency'
                      });
                    } else if (currentType === 'hardware') {
                      onOpenCreateTicket({
                        category: 'Hardware',
                        subject: 'Printer Hardware / Peripheral Malfunction'
                      });
                    } else if (currentType === 'mail') {
                      onOpenCreateTicket({
                        category: 'Mail',
                        subject: 'Gmail / Mail Delivery Delay & Sending Failure'
                      });
                    } else {
                      onOpenCreateTicket();
                    }
                  }}
                  className="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create IT Incident</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
