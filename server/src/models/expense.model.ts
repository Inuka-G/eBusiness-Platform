import prisma from "../config/database.js";

export const getAllExpenses = () => {
  return prisma.expense.findMany({
    include: {
      order: true,
      recordedBy: true,
    },
    orderBy: {
      expenseDate: "desc",
    },
  });
};

export const getExpensesByPeriod = (startDate: Date, endDate: Date) => {
  return prisma.expense.findMany({
    where: {
      expenseDate: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: {
      expenseDate: "desc",
    },
  });
};

export const getTotalExpenses = (startDate: Date, endDate: Date) => {
  return prisma.expense.aggregate({
    where: {
      expenseDate: {
        gte: startDate,
        lte: endDate,
      },
    },
    _sum: {
      amount: true,
    },
  });
};