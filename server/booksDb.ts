import fs from "fs";
import path from "path";
import { Book, DashboardStats } from "../src/types";

let cachedBooks: Book[] | null = null;

export function parseCSV(csvContent: string): string[][] {
  const lines: string[] = [];
  let currentLine = "";
  let insideQuotes = false;

  for (let i = 0; i < csvContent.length; i++) {
    const char = csvContent[i];
    if (char === '"') {
      insideQuotes = !insideQuotes;
      currentLine += char;
    } else if (char === '\n' && !insideQuotes) {
      lines.push(currentLine);
      currentLine = "";
    } else if (char === '\r' && !insideQuotes) {
      // ignore Carriage Return
    } else {
      currentLine += char;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }

  if (lines.length === 0) return [];

  const parseLine = (line: string): string[] => {
    const fields: string[] = [];
    let currentField = "";
    let insideQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === ',' && !insideQuotes) {
        fields.push(currentField.trim());
        currentField = "";
      } else {
        currentField += char;
      }
    }
    fields.push(currentField.trim());
    return fields;
  };

  const headers = parseLine(lines[0]);
  const results: string[][] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const fields = parseLine(line);
    results.push(fields);
  }
  return results;
}

export function getBooks(): Book[] {
  if (cachedBooks) {
    return cachedBooks;
  }

  try {
    const filePath = path.join(process.cwd(), "src", "data", "books.csv");
    const fileContent = fs.readFileSync(filePath, "utf8");
    const parsedLines = parseCSV(fileContent);

    const books: Book[] = parsedLines.map((fields) => {
      // Clean up fields to handle double quotes
      const clean = (val: string) => {
        if (!val) return "";
        let s = val.trim();
        if (s.startsWith('"') && s.endsWith('"')) {
          s = s.substring(1, s.length - 1);
        }
        return s.trim();
      };

      const rank = parseInt(clean(fields[0])) || 0;
      const id = clean(fields[1]);
      const title = clean(fields[2]);
      const subtitle = clean(fields[3] || "");
      const author = clean(fields[4] || "").replace(/\s+/g, " ");
      const publisher = clean(fields[5] || "");
      const publishDate = clean(fields[6] || "");
      const salePrice = parseInt(clean(fields[7])) || 0;
      const regularPrice = parseInt(clean(fields[8])) || 0;
      const earnPoints = parseInt(clean(fields[9])) || 0;
      const salesIndex = parseInt(clean(fields[10])) || 0;
      const rating = parseFloat(clean(fields[11])) || 0.0;
      const reviewCount = parseInt(clean(fields[12])) || 0;

      return {
        rank,
        id,
        title,
        subtitle,
        author,
        publisher,
        publishDate,
        salePrice,
        regularPrice,
        earnPoints,
        salesIndex,
        rating,
        reviewCount,
      };
    });

    cachedBooks = books.filter((b) => b.title);
    return cachedBooks;
  } catch (error) {
    console.error("Error reading or parsing books CSV:", error);
    return [];
  }
}

export function getDashboardStats(): DashboardStats {
  const books = getBooks();
  const totalBooks = books.length;

  if (totalBooks === 0) {
    return {
      totalBooks: 0,
      avgRating: 0,
      avgPrice: 0,
      totalSalesIndex: 0,
      publisherCounts: [],
      authorCounts: [],
      priceDistribution: [],
      ratingDistribution: [],
    };
  }

  // Calculate standard stats
  let totalRating = 0;
  let totalPrice = 0;
  let totalSalesIndex = 0;

  const publishersMap: Record<string, number> = {};
  const authorsMap: Record<string, number> = {};

  // Price ranges: < 15000, 15000-20000, 20000-25000, 25000-30000, >= 30000
  const priceRanges = {
    "1.5만 원 미만": 0,
    "1.5만 - 2만 원": 0,
    "2만 - 2.5만 원": 0,
    "2.5만 - 3만 원": 0,
    "3만 원 이상": 0,
  };

  // Rating ranges: < 8.0, 8.0-9.0, 9.0-9.5, 9.5-9.8, >= 9.8 (or similar based on data)
  // Let's look at the dataset: ratings are mostly 9.0 to 10.0, with some 0.0 or lower
  const ratingRanges = {
    "평점 없음/0점": 0,
    "9.0 미만": 0,
    "9.0 - 9.5점": 0,
    "9.5 - 9.8점": 0,
    "9.8 - 10점": 0,
  };

  books.forEach((book) => {
    totalRating += book.rating;
    totalPrice += book.salePrice;
    totalSalesIndex += book.salesIndex;

    // Publishers frequency
    if (book.publisher) {
      publishersMap[book.publisher] = (publishersMap[book.publisher] || 0) + 1;
    }

    // Authors frequency (clean up low-value data)
    let authorName = book.author;
    if (authorName.includes("저 외")) {
      authorName = authorName.split("저 외")[0].trim();
    }
    if (authorName.includes("저")) {
      authorName = authorName.replace(/저$/, "").trim();
    }
    if (authorName) {
      authorsMap[authorName] = (authorsMap[authorName] || 0) + 1;
    }

    // Price distribution
    if (book.salePrice < 15000) {
      priceRanges["1.5만 원 미만"]++;
    } else if (book.salePrice < 20000) {
      priceRanges["1.5만 - 2만 원"]++;
    } else if (book.salePrice < 25000) {
      priceRanges["2만 - 2.5만 원"]++;
    } else if (book.salePrice < 30000) {
      priceRanges["2.5만 - 3만 원"]++;
    } else {
      priceRanges["3만 원 이상"]++;
    }

    // Rating distribution
    if (book.rating === 0) {
      ratingRanges["평점 없음/0점"]++;
    } else if (book.rating < 9.0) {
      ratingRanges["9.0 미만"]++;
    } else if (book.rating < 9.5) {
      ratingRanges["9.0 - 9.5점"]++;
    } else if (book.rating < 9.8) {
      ratingRanges["9.5 - 9.8점"]++;
    } else {
      ratingRanges["9.8 - 10점"]++;
    }
  });

  const avgRating = parseFloat((totalRating / totalBooks).toFixed(2));
  const avgPrice = Math.round(totalPrice / totalBooks);

  // Top publishers
  const publisherCounts = Object.entries(publishersMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  // Top authors
  const authorCounts = Object.entries(authorsMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  const priceDistribution = Object.entries(priceRanges).map(([range, count]) => ({
    range,
    count,
  }));

  const ratingDistribution = Object.entries(ratingRanges).map(([rating, count]) => ({
    rating,
    count,
  }));

  return {
    totalBooks,
    avgRating,
    avgPrice,
    totalSalesIndex,
    publisherCounts,
    authorCounts,
    priceDistribution,
    ratingDistribution,
  };
}

/**
 * Perform keyword-based RAG search on books. Returns the top matching books.
 */
export function searchBooks(query: string, limit: number = 5): Book[] {
  const books = getBooks();
  if (!query) return books.slice(0, limit);

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return books.slice(0, limit);

  const scoredBooks = books.map((book) => {
    let score = 0;
    const textToSearch = `${book.title} ${book.subtitle} ${book.author} ${book.publisher}`.toLowerCase();

    terms.forEach((term) => {
      if (book.title.toLowerCase().includes(term)) {
        score += 10; // title matches are highly weighted
      }
      if (book.subtitle.toLowerCase().includes(term)) {
        score += 5;
      }
      if (book.author.toLowerCase().includes(term)) {
        score += 8;
      }
      if (book.publisher.toLowerCase().includes(term)) {
        score += 3;
      }
      // partial containment in combined text
      if (textToSearch.includes(term)) {
        score += 1;
      }
    });

    // Add small multiplier for popular books
    if (score > 0) {
      score += book.salesIndex / 100000;
      score += book.rating / 2;
    }

    return { book, score };
  });

  return scoredBooks
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.book)
    .slice(0, limit);
}
