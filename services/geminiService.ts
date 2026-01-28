
import { GoogleGenAI } from "@google/genai";
import { Transaction, Account, CreditCard } from "../types";

export const getFinancialInsights = async (
  transactions: Transaction[],
  accounts: Account[],
  cards: CreditCard[]
) => {
  // Se não houver chave configurada, retorna null para que o front use a IA Local
  if (!process.env.API_KEY) {
    console.warn("Gemini API Key missing. Falling back to local engine.");
    return null; 
  }

  // Fix: Move GoogleGenAI instantiation inside the function to ensure process.env.API_KEY is correctly captured at call time
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const summary = {
    balance: accounts.reduce((acc, a) => acc + a.balance, 0),
    debt: cards.reduce((acc, c) => acc + c.currentSpend, 0),
    recentExpenses: transactions
      .filter(t => t.type === 'EXPENSE')
      .slice(0, 10)
      .map(t => `${t.description}: R$${t.amount}`)
      .join(', ')
  };

  const prompt = `Analise meu perfil financeiro atual:
    Saldo Total em Contas: R$ ${summary.balance.toFixed(2)}
    Dívida Total em Cartões: R$ ${summary.debt.toFixed(2)}
    Últimos gastos: ${summary.recentExpenses}

    Por favor, forneça 3 dicas práticas e curtas em Português para melhorar minha saúde financeira baseada nesses dados. Retorne em formato Markdown amigável para mobile.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: "Você é um consultor financeiro sênior brasileiro, focado em ajudar pessoas a economizar e investir melhor. Seja direto, motivador e profissional.",
        temperature: 0.7,
      },
    });

    return response.text;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null; // Retorna null em caso de erro para acionar o fallback local
  }
};
