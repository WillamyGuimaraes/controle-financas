
import { Transaction, Account, Category } from '../types';
import { CATEGORIES } from '../constants';

export interface LocalInsight {
  title: string;
  message: string;
  type: 'warning' | 'success' | 'info';
}

/**
 * Gera insights rápidos (cards) baseados em heurísticas.
 */
export const getLocalInsights = (
  transactions: Transaction[],
  accounts: Account[]
): LocalInsight[] => {
  const insights: LocalInsight[] = [];
  const now = new Date();
  const currentMonth = now.getMonth();
  
  const monthlyTxs = transactions.filter(t => {
    const d = new Date(t.date);
    return d.getMonth() === currentMonth;
  });

  const income = monthlyTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const expense = monthlyTxs.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);

  // 1. Análise de Fluxo de Caixa
  if (expense > income && income > 0) {
    insights.push({
      title: 'Alerta de Fluxo',
      message: `Seus gastos este mês (R$ ${expense.toFixed(2)}) superaram suas receitas. Considere revisar categorias não essenciais.`,
      type: 'warning'
    });
  }

  // 2. Análise de Categoria Dominante
  const catTotals: Record<string, number> = {};
  monthlyTxs.filter(t => t.type === 'EXPENSE').forEach(t => {
    catTotals[t.categoryId] = (catTotals[t.categoryId] || 0) + t.amount;
  });

  const topCatId = Object.keys(catTotals).reduce((a, b) => catTotals[a] > catTotals[b] ? a : b, '');
  if (topCatId) {
    const cat = CATEGORIES.find(c => c.id === topCatId);
    const perc = (catTotals[topCatId] / expense) * 100;
    if (perc > 40) {
      insights.push({
        title: `Foco em ${cat?.name}`,
        message: `${cat?.icon} Você concentrou ${perc.toFixed(0)}% dos seus gastos em uma única categoria.`,
        type: 'info'
      });
    }
  }

  // 3. Saúde da Reserva
  if (totalBalance > expense * 3 && expense > 0) {
    insights.push({
      title: 'Reserva Saudável',
      message: 'Parabéns! Seu saldo atual cobre mais de 3 meses de seus gastos médios.',
      type: 'success'
    });
  } else if (totalBalance < expense && expense > 0) {
     insights.push({
      title: 'Reserva Baixa',
      message: 'Atenção: Seu saldo total atual é inferior à sua média de gastos mensal.',
      type: 'warning'
    });
  }

  return insights;
};

/**
 * Simula um relatório de LLM (Large Language Model) usando lógica determinística local.
 * Gera um texto Markdown rico analisando os dados.
 */
export const generateLocalFinancialReport = (
  transactions: Transaction[], 
  accounts: Account[]
): string => {
  const now = new Date();
  const currentMonthTxs = transactions.filter(t => {
    const d = new Date(t.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const income = currentMonthTxs.filter(t => t.type === 'INCOME').reduce((s, t) => s + t.amount, 0);
  const expense = currentMonthTxs.filter(t => t.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
  const balance = income - expense;
  const totalAssets = accounts.reduce((s, a) => s + a.balance, 0);

  // Top categorias
  const catTotals: Record<string, number> = {};
  currentMonthTxs.filter(t => t.type === 'EXPENSE').forEach(t => {
    catTotals[t.categoryId] = (catTotals[t.categoryId] || 0) + t.amount;
  });
  const sortedCats = Object.entries(catTotals)
    .sort(([,a], [,b]) => b - a)
    .slice(0, 3)
    .map(([id, val]) => {
      const c = CATEGORIES.find(cat => cat.id === id);
      return `*   **${c?.icon} ${c?.name}**: R$ ${val.toFixed(2)} (${((val/expense)*100).toFixed(0)}%)`;
    });

  let advice = "";
  if (expense > income) {
    advice = "⚠️ **Atenção Imediata**: Você está operando no vermelho este mês. Priorize cortar gastos supérfluos e evite novas dívidas.";
  } else if ((expense / income) > 0.8) {
    advice = "⚠️ **Sinal Amarelo**: Seus gastos consomem mais de 80% da sua renda. Tente aplicar a regra 50/30/20 para equilibrar.";
  } else {
    advice = "✅ **Excelente Gestão**: Você está gastando bem menos do que ganha. Aproveite para investir o excedente.";
  }

  return `
### 📊 Relatório Financeiro Local

**Resumo do Mês**
*   **Entradas**: R$ ${income.toFixed(2)}
*   **Saídas**: R$ ${expense.toFixed(2)}
*   **Resultado Operacional**: R$ ${balance.toFixed(2)}

**Maiores Ofensores (Top 3 Gastos)**
${sortedCats.length > 0 ? sortedCats.join('\n') : '_Sem dados suficientes._'}

---

### 🧠 Análise Estratégica

**Diagnóstico Patrimonial**
Atualmente, seu patrimônio líquido disponível no aplicativo é de **R$ ${totalAssets.toFixed(2)}**. 
${totalAssets < expense * 3 ? "Recomendamos construir uma reserva de emergência de pelo menos 6 meses do seu custo de vida." : "Sua reserva de emergência parece sólida. Considere diversificar em investimentos de maior rendimento."}

**Veredito da IA Local**
${advice}

*Este relatório foi gerado 100% offline pelo motor de análise do FinancePro.*
`;
};
