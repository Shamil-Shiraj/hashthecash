import { db } from "@/db";
import { categories } from "@/db/schema";

const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: "income" | "expense";
  icon: string;
}> = [
  // Expense categories tailored for Sri Lanka
  { name: "Food & Dining", type: "expense", icon: "utensils" },
  { name: "Groceries", type: "expense", icon: "shopping-cart" },
  { name: "Transport & Fuel", type: "expense", icon: "bus" },
  { name: "Utilities & Reloads", type: "expense", icon: "zap" },
  { name: "Rent & Housing", type: "expense", icon: "home" },
  { name: "Healthcare", type: "expense", icon: "heart-pulse" },
  { name: "Shopping", type: "expense", icon: "shopping-bag" },
  { name: "Entertainment", type: "expense", icon: "film" },
  { name: "Education", type: "expense", icon: "book-open" },
  { name: "Other Expense", type: "expense", icon: "circle-dot" },

  // Income categories
  { name: "Salary", type: "income", icon: "briefcase" },
  { name: "Freelance & Side Hustle", type: "income", icon: "laptop" },
  { name: "Gifts & Allowance", type: "income", icon: "gift" },
  { name: "Investment & Interest", type: "income", icon: "trending-up" },
  { name: "Other Income", type: "income", icon: "plus-circle" },
];

export async function seedDefaultCategories(userId: string) {
  await db.insert(categories).values(
    DEFAULT_CATEGORIES.map((cat) => ({
      userId,
      name: cat.name,
      type: cat.type,
      icon: cat.icon,
    }))
  );
}