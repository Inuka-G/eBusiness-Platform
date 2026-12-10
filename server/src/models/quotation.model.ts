import prisma from "../config/database.js";

export const customOrderInclude = {
  customer: {
    select: { id: true, name: true, email: true, phone: true },
  },
  quotation: {
    include: {
      ingredients: {
        include: {
          ingredient: {
            select: { id: true, name: true, unit: true, currentStock: true },
          },
        },
      },
    },
  },
  payments: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      amount: true,
      status: true,
      method: true,
      provider: true,
      payherePaymentId: true,
      referenceNumber: true,
      paidAt: true,
      notes: true,
      createdAt: true,
    },
  },
  statusHistory: {
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      note: true,
      createdAt: true,
    },
  },
} as const;

export const findCustomOrder = (orderId: string) =>
  prisma.order.findFirst({
    where: { id: orderId, orderType: "CUSTOM" },
    include: customOrderInclude,
  });

export const listCustomerCustomOrders = (customerId: string) =>
  prisma.order.findMany({
    where: { customerId, orderType: "CUSTOM" },
    include: customOrderInclude,
    orderBy: { createdAt: "desc" },
  });

export const listAllCustomOrders = () =>
  prisma.order.findMany({
    where: { orderType: "CUSTOM" },
    include: customOrderInclude,
    orderBy: { createdAt: "desc" },
  });
