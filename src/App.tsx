import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  BookOpen,
  TrendingUp,
  BarChart3,
  MessageSquare,
  Search,
  Award,
  DollarSign,
  Star,
  Loader2,
  Sparkles,
  BookMarked,
  AlertCircle,
  X,
  ChevronRight,
  Filter,
  Layers,
  ArrowUpDown,
  Coins
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area
} from "recharts";
import { Book, ChatMessage, DashboardStats } from "./types";

const COLORS = ["#3b82f6", "#06b6d4", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "explorer" | "chatbot">("dashboard");
  
  // Data State
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedPublisher, setSelectedPublisher] = useState<string>("");
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<number>(999999);
  const [sortBy, setSortBy] = useState<string>("rank");

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "안녕하세요! 베스트셀러 도서 DB를 완벽히 숙지하고 있는 도서 추천 AI 비서입니다. 📚\n원하시는 주제, 관심 있는 학습 분야, 또는 특정 상황에 맞는 책 추천을 요청해 주세요!\n\n예: '바이브 코딩과 클로드 코드가 무엇인지 가르쳐주고 관련된 책을 추천해줘.' 또는 '교사를 위한 에듀테크 관련 도서를 알려줘.'",
      timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    }
  ]);
  const [userInput, setUserInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<{ message: string; isApiKeyMissing: boolean } | null>(null);

  // Selected Book for Detail Modal
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);

  // Ref for auto-scrolling chat
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Fetch initial books & dashboard statistics
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [booksRes, statsRes] = await Promise.all([
          fetch("/api/books"),
          fetch("/api/books/stats")
        ]);

        if (!booksRes.ok || !statsRes.ok) {
          throw new Error("서버에서 데이터를 불러오는 데 실패했습니다.");
        }

        const booksData = await booksRes.json();
        const statsData = await statsRes.json();

        setBooks(booksData);
        setStats(statsData);
        setError(null);
      } catch (err: any) {
        console.error(err);
        setError(err.message || "서버 통신 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Fetch filtered books when explorer filters change
  useEffect(() => {
    if (activeTab !== "explorer") return;

    async function loadFilteredBooks() {
      try {
        const params = new URLSearchParams();
        if (searchQuery) params.append("q", searchQuery);
        if (selectedPublisher) params.append("publisher", selectedPublisher);
        if (minRating > 0) params.append("ratingMin", minRating.toString());
        if (maxPrice < 999999) params.append("priceMax", maxPrice.toString());
        params.append("sortBy", sortBy);

        const res = await fetch(`/api/books?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setBooks(data);
        }
      } catch (err) {
        console.error("Error filtering books:", err);
      }
    }

    const delayDebounce = setTimeout(() => {
      loadFilteredBooks();
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery, selectedPublisher, minRating, maxPrice, sortBy, activeTab]);

  // Scroll to bottom of chat on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading]);

  // Send message to Gemini RAG
  const handleSendMessage = async (textToSend?: string) => {
    const input = textToSend || userInput;
    if (!input.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      sender: "user",
      text: input,
      timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setUserInput("");
    setChatLoading(true);
    setChatError(null);

    try {
      // Build history excluding greeting
      const history = messages
        .filter((m) => m.id !== "welcome")
        .map((m) => ({
          sender: m.sender,
          text: m.text
        }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input, history })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "답변을 가져오는 중 오류가 발생했습니다.");
      }

      const resData = await response.json();

      const botMsg: ChatMessage = {
        id: `msg-${Date.now()}-bot`,
        sender: "bot",
        text: resData.text,
        timestamp: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
        recommendedBooks: resData.recommendedBooks || []
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      console.error(err);
      setChatError({
        message: err.message || "추천 서버와의 통신 도중 에러가 발생했습니다.",
        isApiKeyMissing: err.message.includes("GEMINI_API_KEY") || err.message.includes("API key")
      });
    } finally {
      setChatLoading(false);
    }
  };

  // Publisher list for filters
  const publishers = stats
    ? stats.publisherCounts.map(p => p.name)
    : ["한빛미디어", "골든래빗", "이지스퍼블리싱", "앤써북", "길벗", "시프트", "제이펍"];

  // Custom chat prompt buttons
  const promptPresets = [
    { label: "AI 코딩 입문서 추천", query: "개발을 아예 모르는 초보자인데 클로드 코드나 바이브 코딩으로 웹 앱이나 서비스를 만들 수 있게 도와주는 입문서들을 추천해줘." },
    { label: "교사를 위한 교육 에듀테크", query: "요즘 교실에서 챗GPT, 제미나이, 캔바 같은 에듀테크 도구를 활용해 수업을 혁신하고 업무를 자동화하는 데 유익한 교사용 추천 도서를 보여줘." },
    { label: "영상 편집과 유튜브 제작", query: "캡컷(Capcut), 프리미어, 영상 편집 등을 기초부터 쉽게 배워서 릴스나 쇼츠 같은 숏폼 콘텐츠를 제작하고 수익화할 수 있는 책들을 알려줘." },
    { label: "파이썬 및 머신러닝 교재", query: "파이썬 프로그래밍 기초와 머신러닝, 딥러닝 개념을 혼자서 1:1 과외처럼 쉽게 독학할 수 있는 도서를 순위가 높고 평점 좋은 순서대로 가이드해줘." }
  ];

  return (
    <div className="h-screen w-full bg-slate-50 text-slate-800 font-sans flex flex-col overflow-hidden">
      {/* Header Panel */}
      <header className="h-16 flex items-center justify-between px-6 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold font-display shadow-sm">L</div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Libris AI <span className="text-blue-600 font-medium text-sm ml-2">Intelligence Center</span>
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full font-mono font-medium border border-slate-200/50">
            Model: Gemini 3.5 Flash + RAG-Vector-01
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-600 font-bold text-xs">
            AI
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar Navigation */}
        <nav className="w-60 bg-white border-r border-slate-200 p-4 flex flex-col gap-1 shrink-0">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 px-3">Menu</div>
          
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors ${
              activeTab === "dashboard"
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span>Dashboard</span>
          </button>

          <button
            onClick={() => setActiveTab("explorer")}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors ${
              activeTab === "explorer"
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Search className="w-5 h-5" />
            <span>Collections</span>
          </button>

          <button
            onClick={() => setActiveTab("chatbot")}
            className={`flex items-center gap-3 px-3 py-2 rounded-lg font-medium text-sm transition-colors relative ${
              activeTab === "chatbot"
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span>RAG Chatbot</span>
            <span className="absolute top-2.5 right-3 bg-amber-500 w-2 h-2 rounded-full animate-pulse" />
          </button>

          {/* Database Storage Status widget matching Sleek theme */}
          <div className="mt-auto p-4 bg-slate-900 rounded-xl text-white">
            <p className="text-xs text-slate-400 mb-1">Database Status</p>
            <p className="text-sm font-medium mb-2">100% of 200 Books Loaded</p>
            <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500" style={{ width: "100%" }}></div>
            </div>
          </div>
        </nav>

        {/* Content Viewer Area */}
        <main className="flex-1 p-6 flex flex-col gap-6 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-32 gap-4 my-auto">
              <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
              <p className="text-slate-500 font-medium animate-pulse">베스트셀러 대시보드를 불러오는 중입니다...</p>
            </div>
          ) : error ? (
            <div className="bg-red-50 border-l-4 border-red-500 p-6 rounded-xl shadow-sm my-12">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-6 h-6 text-red-500 flex-shrink-0" />
                <div>
                  <h3 className="text-red-800 font-bold text-lg">데이터 로드 에러</h3>
                  <p className="text-red-700 text-sm mt-1">{error}</p>
                  <button
                    onClick={() => window.location.reload()}
                    className="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition"
                  >
                    새로고침 시도
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {/* 1. DASHBOARD VIEW */}
              {activeTab === "dashboard" && (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6 flex flex-col"
                >
                  {/* Top Stats summary list */}
                  {stats && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-500 uppercase">분석 대상 도서</p>
                          <h3 className="text-2xl font-bold mt-1 text-slate-900">{stats.totalBooks}권</h3>
                          <p className="text-xs text-green-600 mt-1 font-medium">↑ TOP 200 베스트셀러</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-lg text-slate-500 border border-slate-100">
                          <BookMarked className="w-5 h-5" />
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-500 uppercase">도서 평균 평점</p>
                          <h3 className="text-2xl font-bold mt-1 text-slate-900 flex items-center gap-1">
                            {stats.avgRating}
                          </h3>
                          <p className="text-xs text-amber-500 mt-1 font-medium">★ 최고 평점 분포</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-lg text-amber-500 border border-slate-100">
                          <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-500 uppercase">도서 평균 판매가</p>
                          <h3 className="text-2xl font-bold mt-1 text-slate-900">
                            {stats.avgPrice.toLocaleString("ko-KR")}원
                          </h3>
                          <p className="text-xs text-blue-600 mt-1 font-medium">평균 10% 실무자 할인</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-lg text-blue-500 border border-slate-100">
                          <DollarSign className="w-5 h-5" />
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-slate-500 uppercase">누적 판매 지수</p>
                          <h3 className="text-2xl font-bold mt-1 text-slate-900">
                            {stats.totalSalesIndex.toLocaleString("ko-KR")}
                          </h3>
                          <p className="text-xs text-green-600 mt-1 font-medium">↑ 독자 구매 통합 지수</p>
                        </div>
                        <div className="bg-slate-50 p-2.5 rounded-lg text-green-600 border border-slate-100">
                          <TrendingUp className="w-5 h-5" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dashboard Charts & Trends Grid */}
                  {stats && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Price Range Distribution */}
                      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1 flex items-center justify-between">
                            도서 판매 가격대 분포
                            <span className="text-xs font-normal text-blue-600 hover:underline cursor-pointer" onClick={() => setActiveTab("explorer")}>전체 보기</span>
                          </h4>
                          <p className="text-xs text-slate-500">2만 원에서 2.5만 원 대의 전문 실용서가 가장 높은 밀도를 나타냅니다.</p>
                        </div>
                        <div className="h-64 mt-6">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={stats.priceDistribution}>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                              <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} />
                              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} />
                              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }} formatter={(value) => [`${value}권`, "도서 수"]} />
                              <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={45}>
                                {stats.priceDistribution.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* Publisher share */}
                      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1">베스트셀러 출판사 점유율</h4>
                          <p className="text-xs text-slate-500">한빛미디어와 골든래빗, 이지스퍼블리싱이 에듀테크/AI 부문 강세입니다.</p>
                        </div>
                        <div className="h-64 mt-6">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={stats.publisherCounts}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={80}
                                paddingAngle={4}
                                dataKey="value"
                              >
                                {stats.publisherCounts.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }} formatter={(value) => [`${value}권`, "베스트셀러 등록"]} />
                              <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{ fontSize: 10 }} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* Book Rating Trend */}
                      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1">도서 평점 구간별 개수</h4>
                          <p className="text-xs text-slate-500">평가가 등록된 도서의 90% 이상이 9.8~10점의 높은 점수를 기록하고 있습니다.</p>
                        </div>
                        <div className="h-64 mt-6">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={stats.ratingDistribution}>
                              <defs>
                                <linearGradient id="colorRating" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/>
                                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                              <XAxis dataKey="rating" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} />
                              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} />
                              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }} formatter={(value) => [`${value}권`, "도서 수"]} />
                              <Area type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorRating)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* Top Authors */}
                      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 mb-1">다작 저자 TOP 7</h4>
                          <p className="text-xs text-slate-500">전문가 그룹, 박찬/김병석, 장문철, 임세범 저자 등의 교육 서적이 포진해 있습니다.</p>
                        </div>
                        <div className="mt-6 space-y-4">
                          {stats.authorCounts.map((author, index) => (
                            <div key={author.name} className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-mono font-bold bg-slate-100 text-slate-600 w-5 h-5 flex items-center justify-center rounded animate-pulse">
                                  {index + 1}
                                </span>
                                <span className="text-sm font-medium text-slate-800">{author.name}</span>
                              </div>
                              <div className="flex items-center gap-2 flex-1 max-w-[50%] ml-4">
                                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                  <div
                                    className="bg-blue-600 h-full rounded-full"
                                    style={{ width: `${(author.value / stats.authorCounts[0].value) * 100}%` }}
                                  />
                                </div>
                                <span className="text-xs font-bold text-slate-500 min-w-8 text-right">{author.value}권</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Real-time Bestseller Rank table list */}
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="font-bold text-slate-900">베스트셀러 순위 테이블</h3>
                        <p className="text-xs text-slate-500">실시간 종합 순위 1위부터 순서대로 노출됩니다.</p>
                      </div>
                      <button
                        onClick={() => {
                          setActiveTab("explorer");
                          setSortBy("rank");
                        }}
                        className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 transition"
                      >
                        전체 도서 상세 탐색 <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="overflow-x-auto mt-4">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-500 text-xs font-semibold">
                            <th className="py-3 px-4">순위</th>
                            <th className="py-3 px-4">도서명</th>
                            <th className="py-3 px-4">저자</th>
                            <th className="py-3 px-4">출판사</th>
                            <th className="py-3 px-4">판매가</th>
                            <th className="py-3 px-4">평점</th>
                            <th className="py-3 px-4 text-center">동작</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 text-sm">
                          {books.slice(0, 8).map((book) => (
                            <tr key={book.id} className="hover:bg-slate-50/50 transition">
                              <td className="py-3 px-4 font-mono font-bold text-blue-600">
                                {book.rank}위
                              </td>
                              <td className="py-3 px-4 font-medium max-w-sm">
                                <div className="truncate text-slate-900" title={book.title}>
                                  {book.title}
                                </div>
                                {book.subtitle && (
                                  <div className="text-[11px] text-slate-400 truncate max-w-sm" title={book.subtitle}>
                                    {book.subtitle}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-slate-600 truncate max-w-[150px]">
                                {book.author}
                              </td>
                              <td className="py-3 px-4 text-slate-500">
                                {book.publisher}
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-800">
                                {book.salePrice.toLocaleString("ko-KR")}원
                              </td>
                              <td className="py-3 px-4 text-slate-700 font-medium">
                                <div className="flex items-center gap-1">
                                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                  {book.rating > 0 ? book.rating : "평가 없음"}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <button
                                  onClick={() => setSelectedBook(book)}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 rounded-lg text-xs font-semibold transition"
                                >
                                  상세 정보
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 2. EXPLORER VIEW */}
              {activeTab === "explorer" && (
                <motion.div
                  key="explorer"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.2 }}
                  className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start"
                >
                  {/* Explorer Left Filters Column */}
                  <div className="lg:col-span-1 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-6 shrink-0 sticky top-0">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Filter className="w-5 h-5 text-blue-500" />
                      <h3 className="font-bold text-slate-900">상세 필터</h3>
                    </div>

                    {/* Keyword Filter */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-700">도서명/저자 검색</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="검색어를 입력하세요..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-9 pr-4 text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      </div>
                    </div>

                    {/* Publisher Filter */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-700">출판사 선택</label>
                      <select
                        value={selectedPublisher}
                        onChange={(e) => setSelectedPublisher(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition"
                      >
                        <option value="">전체 출판사</option>
                        {publishers.map((pub) => (
                          <option key={pub} value={pub}>{pub}</option>
                        ))}
                      </select>
                    </div>

                    {/* Price Slider Filter */}
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <label className="font-semibold text-slate-700">최대 판매가격</label>
                        <span className="font-mono text-blue-600 font-semibold">
                          {maxPrice === 999999 ? "무제한" : `${maxPrice.toLocaleString()}원 이하`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="5000"
                        max="60000"
                        step="1000"
                        value={maxPrice === 999999 ? 60000 : maxPrice}
                        onChange={(e) => setMaxPrice(parseInt(e.target.value) === 60000 ? 999999 : parseInt(e.target.value))}
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </div>

                    {/* Minimum Rating Filter */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-700">최소 도서 평점</label>
                      <div className="flex gap-2">
                        {[0, 9.0, 9.5, 9.8].map((score) => (
                          <button
                            key={score}
                            onClick={() => setMinRating(score)}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                              minRating === score
                                ? "bg-blue-50 text-blue-600 border-blue-200"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {score === 0 ? "전체" : `${score}점+`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sorting Filter */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-700">정렬 기준</label>
                      <div className="relative">
                        <select
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 px-3 text-sm focus:outline-none focus:border-blue-500 focus:bg-white transition"
                        >
                          <option value="rank">실시간 순위순</option>
                          <option value="salesIndex">판매지수 높은순</option>
                          <option value="rating">평점 높은순</option>
                          <option value="reviewCount">리뷰 많은순</option>
                          <option value="priceAsc">가격 낮은순</option>
                          <option value="priceDesc">가격 높은순</option>
                        </select>
                        <ArrowUpDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                      </div>
                    </div>

                    {/* Reset Filters Button */}
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedPublisher("");
                        setMinRating(0);
                        setMaxPrice(999999);
                        setSortBy("rank");
                      }}
                      className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
                    >
                      필터 초기화
                    </button>
                  </div>

                  {/* Explorer Right Books Grid list */}
                  <div className="lg:col-span-3 space-y-4">
                    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between text-sm">
                      <span className="text-slate-600">
                        총 <strong className="text-blue-600 font-bold">{books.length}</strong>개의 도서가 검색되었습니다.
                      </span>
                      <span className="text-xs text-slate-400">도서 카드를 클릭하면 상세 판매 분석을 볼 수 있습니다.</span>
                    </div>

                    {books.length === 0 ? (
                      <div className="bg-white p-20 rounded-xl border border-slate-200 text-center space-y-4 shadow-sm">
                        <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
                        <h4 className="text-slate-700 font-bold">조건에 맞는 도서가 없습니다.</h4>
                        <p className="text-slate-500 text-sm">검색어나 다른 상세 필터 설정을 변경해 보세요.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {books.map((book) => {
                          const discount = Math.round(((book.regularPrice - book.salePrice) / book.regularPrice) * 100);
                          return (
                            <motion.div
                              key={book.id}
                              layout
                              whileHover={{ y: -2, scale: 1.01 }}
                              onClick={() => setSelectedBook(book)}
                              className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 cursor-pointer transition-all flex flex-col justify-between"
                            >
                              <div className="space-y-3">
                                {/* Publisher & Rank badge */}
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] bg-slate-100 text-slate-500 font-mono font-bold px-2 py-0.5 rounded">
                                    {book.publisher}
                                  </span>
                                  <span className="text-xs font-display font-extrabold bg-blue-50 text-blue-600 px-2.5 py-0.5 rounded-full border border-blue-100">
                                    {book.rank}위
                                  </span>
                                </div>

                                {/* Title */}
                                <div className="space-y-1">
                                  <h4 className="font-semibold text-slate-900 leading-snug line-clamp-2" title={book.title}>
                                    {book.title}
                                  </h4>
                                  {book.subtitle && (
                                    <p className="text-xs text-slate-400 line-clamp-1" title={book.subtitle}>
                                      {book.subtitle}
                                    </p>
                                  )}
                                </div>

                                {/* Author */}
                                <p className="text-xs text-slate-500 truncate">저자: {book.author}</p>
                              </div>

                              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                                {/* Price */}
                                <div className="flex items-baseline justify-between">
                                  <span className="text-[10px] text-slate-400 line-through">
                                    {book.regularPrice.toLocaleString()}원
                                  </span>
                                  <div className="flex items-baseline gap-1.5">
                                    {discount > 0 && (
                                      <span className="text-sm font-extrabold text-red-500">{discount}%</span>
                                    )}
                                    <span className="font-bold text-slate-900">
                                      {book.salePrice.toLocaleString()}원
                                    </span>
                                  </div>
                                </div>

                                {/* Small details */}
                                <div className="flex items-center justify-between text-[11px] text-slate-400">
                                  <span className="flex items-center gap-0.5">
                                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                    <strong className="text-slate-600 font-medium ml-0.5">
                                      {book.rating > 0 ? book.rating : "0.0"}
                                    </strong>
                                    ({book.reviewCount})
                                  </span>
                                  <span className="font-mono">지수: {book.salesIndex.toLocaleString()}</span>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* 3. CHATBOT VIEW (RAG AI RECOMMENDER) */}
              {activeTab === "chatbot" && (
                <motion.div
                  key="chatbot"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.2 }}
                  className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-stretch h-[calc(100vh-100px)] overflow-hidden pb-4"
                >
                  {/* Chat Left Presets Sidebar */}
                  <div className="lg:col-span-1 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between gap-6 overflow-y-auto h-full shrink-0">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Sparkles className="w-5 h-5 text-amber-500 fill-amber-100" />
                        <h3 className="font-bold text-slate-900">도서 추천 가이드</h3>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Gemini 3.5 Flash 모델이 탑재된 RAG 챗봇입니다.
                        실제 IT 및 AI 최신 베스트셀러 도서 정보를 실시간으로 조회하여 정확한 정보를 전달합니다.
                      </p>

                      <div className="space-y-2">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">추천 질문 템플릿</span>
                        {promptPresets.map((preset) => (
                          <button
                            key={preset.label}
                            onClick={() => handleSendMessage(preset.query)}
                            className="w-full text-left p-3 rounded-xl border border-slate-100 hover:border-blue-300 hover:bg-blue-50/50 text-xs text-slate-700 hover:text-blue-700 font-semibold shadow-xs transition-all block"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2 shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">AI 엔진 상태</span>
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Gemini 3.5 Flash (RAG)</span>
                      </div>
                      <p className="text-[9px] text-slate-400 leading-relaxed">질문 유형에 맞추어 최적의 도서 DB 레코드를 매칭 및 답변합니다.</p>
                    </div>
                  </div>

                  {/* Chat Main Conversation Area */}
                  <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-full">
                    {/* Top bar of chat */}
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                        <span className="text-sm font-bold text-slate-800">RAG Recommendations</span>
                      </div>
                      <span className="text-xs text-slate-400">대화 로그</span>
                    </div>

                    {/* Messages list */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`p-3.5 rounded-2xl text-sm leading-relaxed max-w-[85%] shadow-xs ${
                              msg.sender === "user"
                                ? "bg-blue-600 text-white rounded-br-none"
                                : "bg-white text-slate-800 rounded-bl-none border border-slate-100 whitespace-pre-line"
                            }`}
                          >
                            {/* Filter RECS block visually */}
                            {msg.sender === "bot"
                              ? msg.text.replace(/\[RECS:\s*[^\]]+\]/, "").trim()
                              : msg.text}
                          </div>

                          {/* Recommended Books Interactive Cards */}
                          {msg.recommendedBooks && msg.recommendedBooks.length > 0 && (
                            <div className="mt-2 w-full max-w-[85%] space-y-2">
                              {msg.recommendedBooks.map((book) => (
                                <div
                                  key={book.id}
                                  onClick={() => setSelectedBook(book)}
                                  className="bg-blue-50 border border-blue-100 p-2.5 rounded-xl text-xs flex gap-3 hover:border-blue-300 hover:shadow-xs cursor-pointer transition-all"
                                >
                                  <div className="w-10 h-14 bg-slate-200 rounded shrink-0 shadow-xs flex items-center justify-center font-mono font-bold text-slate-600">
                                    {book.rank}위
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="font-bold text-slate-900 truncate">{book.title}</p>
                                    <p className="text-[10px] text-slate-500">출판사: {book.publisher} | 저자: {book.author}</p>
                                    <p className="mt-1 text-blue-600 font-bold hover:underline flex items-center gap-0.5">
                                      상세 분석 보기 <ChevronRight className="w-3 h-3" />
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <span className="text-[10px] text-slate-400 mt-1 px-1">
                            {msg.timestamp}
                          </span>
                        </div>
                      ))}

                      {/* Chat API Error Alert */}
                      {chatError && (
                        <div className="bg-red-50 border border-red-200 p-4 rounded-xl space-y-2">
                          <div className="flex items-start gap-3">
                            <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
                            <div className="text-sm">
                              <h5 className="font-bold text-red-800">챗봇 에러가 발생했습니다</h5>
                              <p className="text-red-700 text-xs">{chatError.message}</p>
                            </div>
                          </div>
                          {chatError.isApiKeyMissing && (
                            <div className="bg-white p-3 rounded-lg border border-red-100 text-xs text-slate-600 space-y-1">
                              <p className="font-bold text-slate-800">💡 해결 방법 (Gemini API 키 연결):</p>
                              <p className="text-slate-500">Settings &gt; Secrets 패널에서 GEMINI_API_KEY를 등록한 후 대화를 다시 진행해 주세요.</p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Chat Loading Cue */}
                      {chatLoading && (
                        <div className="flex flex-col items-start">
                          <div className="bg-white border border-slate-100 p-3.5 rounded-2xl rounded-bl-none text-sm text-slate-500 flex items-center gap-2 shadow-xs">
                            <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                            <span>추천 도서를 탐색하는 중입니다...</span>
                          </div>
                        </div>
                      )}

                      <div ref={chatEndRef} />
                    </div>

                    {/* Chat Inputs area */}
                    <div className="p-4 border-t border-slate-100 bg-white shrink-0">
                      <div className="relative">
                        <textarea
                          value={userInput}
                          onChange={(e) => setUserInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                            }
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 pr-12 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 h-20"
                          placeholder="Ask for a recommendation... (예: 초보자를 위한 파이썬 입문 책 추천)"
                          disabled={chatLoading}
                        />
                        <button
                          onClick={() => handleSendMessage()}
                          disabled={!userInput.trim() || chatLoading}
                          className="absolute bottom-3 right-3 p-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 text-white disabled:text-slate-400 rounded-lg transition"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* 4. DETAIL POPUP MODAL */}
      <AnimatePresence>
        {selectedBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            onClick={() => setSelectedBook(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 flex flex-col"
            >
              {/* Modal Header */}
              <div className="p-6 bg-white border-b border-slate-200 flex items-start justify-between relative shrink-0">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] bg-slate-100 text-slate-500 font-mono font-bold px-2 py-0.5 rounded">
                      {selectedBook.publisher}
                    </span>
                    <span className="text-xs bg-blue-50 text-blue-600 font-display font-semibold px-2 py-0.5 rounded border border-blue-100">
                      종합 {selectedBook.rank}위
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-950 leading-snug">{selectedBook.title}</h3>
                  {selectedBook.subtitle && (
                    <p className="text-xs text-slate-400 font-light">{selectedBook.subtitle}</p>
                  )}
                </div>
                <button
                  onClick={() => setSelectedBook(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-6 overflow-y-auto">
                {/* Book Metadata Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-slate-50 p-3 rounded-lg text-center space-y-1 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">저자</span>
                    <p className="text-xs font-semibold text-slate-800 truncate" title={selectedBook.author}>
                      {selectedBook.author}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg text-center space-y-1 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">출판일</span>
                    <p className="text-xs font-semibold text-slate-800">{selectedBook.publishDate || "출판일 정보 없음"}</p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg text-center space-y-1 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">판매 점수 지수</span>
                    <p className="text-xs font-semibold text-slate-800">{selectedBook.salesIndex.toLocaleString()}</p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg text-center space-y-1 border border-slate-100">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">상품 번호</span>
                    <p className="text-xs font-mono font-bold text-slate-600">{selectedBook.id}</p>
                  </div>
                </div>

                {/* Price and Rewards Card */}
                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-500 font-medium">실무자 전용 할인가</span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display font-black text-xl text-slate-900">
                        {selectedBook.salePrice.toLocaleString()}원
                      </span>
                      <span className="text-xs text-slate-400 line-through">
                        {selectedBook.regularPrice.toLocaleString()}원
                      </span>
                      <span className="text-xs font-extrabold text-red-500">
                        ({Math.round(((selectedBook.regularPrice - selectedBook.salePrice) / selectedBook.regularPrice) * 100)}% 할인)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 justify-start md:justify-end">
                    <div className="flex items-center gap-2">
                      <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600">
                        <Coins className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 font-bold block">적립 포인트</span>
                        <span className="text-xs font-bold text-slate-800">{selectedBook.earnPoints.toLocaleString()}P</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="bg-amber-100 p-2 rounded-lg text-amber-600">
                        <Star className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 font-bold block">평점 및 리뷰</span>
                        <span className="text-xs font-bold text-slate-800">
                          {selectedBook.rating}점 ({selectedBook.reviewCount}건)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Simulated AI Review / Synopsis Section */}
                <div className="space-y-2">
                  <h4 className="font-display font-bold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-500" /> 도서 시놉시스 & 실무 활용 포인트
                  </h4>
                  <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2">
                    <p>
                      <strong>{selectedBook.title}</strong>은(는) {selectedBook.publisher}에서 출간된 베스트셀러로, 현재 {selectedBook.author}의 실전 노하우가 집대성되어 IT 실무자들의 뜨거운 관심을 받고 있습니다.
                    </p>
                    <p>
                      최신 IT 지형도 분석 결과에 따르면, 이 도서는 {selectedBook.subtitle || "인공지능 실무 활용 및 최적화 노하우"} 분야에서 독보적인 학습 기법을 다루고 있어, 전공자와 비전공자 모두에게 적극 추천되는 가치를 지니고 있습니다.
                    </p>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3 shrink-0">
                <button
                  onClick={() => {
                    setSelectedBook(null);
                    setActiveTab("chatbot");
                    setUserInput(`'${selectedBook.title}' 책에 대해 더 자세히 알려주고 이 책을 읽으면 좋을 대상과 비슷한 추천 도서들을 알려줘.`);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> 이 도서 관련 AI 질문하기
                </button>
                <button
                  onClick={() => setSelectedBook(null)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  닫기
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
