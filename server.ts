import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { getBooks, getDashboardStats, searchBooks } from "./server/booksDb";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// API Routes

// 1. Get stats for dashboard
app.get("/api/books/stats", (req, res) => {
  try {
    const stats = getDashboardStats();
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Search / filter books
app.get("/api/books", (req, res) => {
  try {
    const query = (req.query.q as string) || "";
    const publisher = (req.query.publisher as string) || "";
    const ratingMin = parseFloat(req.query.ratingMin as string) || 0;
    const priceMax = parseInt(req.query.priceMax as string) || 999999;
    const sortBy = (req.query.sortBy as string) || "rank"; // rank, salesIndex, rating, reviewCount, price
    
    let books = getBooks();

    if (query) {
      books = searchBooks(query, 200); // search top 200 matches
    }

    if (publisher) {
      books = books.filter(b => b.publisher === publisher);
    }

    if (ratingMin > 0) {
      books = books.filter(b => b.rating >= ratingMin);
    }

    if (priceMax < 999999) {
      books = books.filter(b => b.salePrice <= priceMax);
    }

    // Sorting
    if (sortBy === "rank") {
      books.sort((a, b) => a.rank - b.rank); // Rank 1 at top
    } else if (sortBy === "salesIndex") {
      books.sort((a, b) => b.salesIndex - a.salesIndex);
    } else if (sortBy === "rating") {
      books.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === "reviewCount") {
      books.sort((a, b) => b.reviewCount - a.reviewCount);
    } else if (sortBy === "priceAsc") {
      books.sort((a, b) => a.salePrice - b.salePrice);
    } else if (sortBy === "priceDesc") {
      books.sort((a, b) => b.salePrice - a.salePrice);
    }

    res.json(books);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: Lazy Gemini client initialization to prevent crash on startup if key is missing
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY environment variable is not configured. Please set it in AI Studio UI Settings > Secrets.");
  }
  
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// 3. RAG Chatbot recommender
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Message is required." });
    }

    // 1. Fetch relevant books for RAG context
    // Search the database with user's message query to find most relevant books
    const retrievedBooks = searchBooks(message, 8);

    // 2. Format context for Gemini
    let booksContext = "No relevant books found in the bestseller list.";
    if (retrievedBooks.length > 0) {
      booksContext = retrievedBooks.map((book, idx) => {
        return `[Book ${idx + 1}]
- Rank: ${book.rank}위
- Product Number: ${book.id}
- Title: ${book.title} ${book.subtitle ? `(${book.subtitle})` : ""}
- Author: ${book.author}
- Publisher: ${book.publisher}
- Publish Date: ${book.publishDate}
- Price: 판매가 ${book.salePrice}원 (정가: ${book.regularPrice}원)
- Review stats: 평점 ${book.rating}점, 리뷰수 ${book.reviewCount}개
- Bestseller Sales Index: ${book.salesIndex}
`;
      }).join("\n");
    }

    // 3. Setup Gemini instructions
    const systemInstruction = `당신은 대한민국 베스트셀러 도서 정보를 추천하고 상담해주는 전문 "도서 추천 AI 비서"입니다. 
제공되는 [도서 DB 검색 결과]를 바탕으로, 사용자의 질문에 어울리는 최적의 도서를 친절하게 추천해 주세요. 

[답변 가이드라인]
1. 반드시 친절하고 정중한 한국어 존댓말을 사용하여 가독성 높은 구조로 작성해 주세요. (마크다운 제목, 글머리 기호 사용 등)
2. 도서를 추천할 때 책의 정확한 제목, 저자, 출판사, 가격, 순위 정보를 언급하여 신뢰도를 높여 주세요.
3. 제공되지 않은 지어낸 도서 정보나 허위 사실은 절대 추천하지 말고, 오직 제공된 [도서 DB 검색 결과]에 기반하여 정보를 전달해 주세요.
4. 사용자에게 알맞은 도서를 1~3권 핵심적으로 매칭하여 권장해 주세요.
5. 대화 마지막에는 추천한 도서들의 상품번호(Product Number)를 반드시 "[RECS: id1, id2...]" 형태로 적어주세요. 
   예를 들어 상품번호가 '189114943'과 '167573138'인 책을 추천했다면, 본문 맨 마지막에 줄바꿈 후 "[RECS: 189114943, 167573138]" 라고 포함해야 합니다. 
   이 태그는 프론트엔드가 감지하여 책의 인터랙티브 상세 카드를 사용자에게 띄워주는 역할을 합니다. 반드시 본문에 포함시켜 주세요.`;

    const userPrompt = `사용자 질문: "${message}"

[도서 DB 검색 결과]
${booksContext}

제공된 베스트셀러 도서 정보를 기반으로 사용자의 요구사항에 맞는 최고의 책들을 비교 분석하여 추천 답변을 작성해 주세요.`;

    // 4. Send request to Gemini API
    const ai = getGeminiClient();
    
    // Convert format for history
    const contents: any[] = [];
    if (history && Array.isArray(history)) {
      history.forEach((h: any) => {
        contents.push({
          role: h.sender === "user" ? "user" : "model",
          parts: [{ text: h.text }]
        });
      });
    }
    // Add current user prompt
    contents.push({
      role: "user",
      parts: [{ text: userPrompt }]
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      }
    });

    const botText = response.text || "죄송합니다. 답변을 생성할 수 없습니다.";

    // 5. Parse recommended book IDs from the bot response
    const recsRegex = /\[RECS:\s*([^\]]+)\]/;
    const match = botText.match(recsRegex);
    let recommendedBooks: typeof retrievedBooks = [];
    
    if (match && match[1]) {
      const ids = match[1].split(",").map(id => id.trim());
      const allBooks = getBooks();
      recommendedBooks = allBooks.filter(b => ids.includes(b.id));
    } else {
      // Fallback: If no strict format match, find books that were in context and mentioned in text
      recommendedBooks = retrievedBooks.filter(book => botText.includes(book.title.substring(0, 10))).slice(0, 3);
    }

    res.json({
      text: botText,
      recommendedBooks
    });

  } catch (err: any) {
    console.error("Gemini API Error:", err.message);
    res.status(500).json({ 
      error: err.message,
      isApiKeyMissing: err.message.includes("GEMINI_API_KEY") 
    });
  }
});

// Vite Middleware & Static Serving Setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Fullstack Server] running on http://localhost:${PORT}`);
  });
}

startServer();
