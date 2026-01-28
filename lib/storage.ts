
export const saveToLocal = (key: string, data: any) => {
  localStorage.setItem(`finance_pro_${key}`, JSON.stringify(data));
};

export const getFromLocal = <T,>(key: string, defaultValue: T): T => {
  const data = localStorage.getItem(`finance_pro_${key}`);
  return data ? JSON.parse(data) : defaultValue;
};
