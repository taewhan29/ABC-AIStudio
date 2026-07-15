export interface Book {
  rank: number; // 순위
  id: string; // 상품번호
  title: string; // 도서명
  subtitle: string; // 부제목
  author: string; // 저자
  publisher: string; // 출판사
  publishDate: string; // 출판일
  salePrice: number; // 판매가
  regularPrice: number; // 정가
  earnPoints: number; // 적립포인트
  salesIndex: number; // 판매지수
  rating: number; // 평점
  reviewCount: number; // 리뷰수
}

export interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  text: string;
  timestamp: string;
  recommendedBooks?: Book[]; // AI-recommended books in this turn
}

export interface DashboardStats {
  totalBooks: number;
  avgRating: number;
  avgPrice: number;
  totalSalesIndex: number;
  publisherCounts: { name: string; value: number }[];
  authorCounts: { name: string; value: number }[];
  priceDistribution: { range: string; count: number }[];
  ratingDistribution: { rating: string; count: number }[];
}
