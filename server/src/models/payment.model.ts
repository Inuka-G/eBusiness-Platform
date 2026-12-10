import type {
  DeliveryMethod,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import prisma from "../config/database.js";

export interface PaymentRecord {
  id: string;
  orderId: string;
  provider: string;
  payherePaymentId: string | null;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusCode: number | null;
  statusMessage: string | null;
  referenceNumber: string | null;
  paidAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderItemForPayment {
  id: string;
  productId: string | null;
  itemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface OrderCustomerForPayment {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
}

export interface OrderQuotationForPayment {
  id: string;
  quotationNumber: string;
  status: string;
  totalQuotedPrice: number;
}

export interface OrderForPayment {
  id: string;
  orderNumber: string;
  customerId: string;
  orderType: OrderType;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryDate: Date | null;
  deliveryFee: number;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  confirmedAt: Date | null;
  customDescription?: string | null;
  quotation?: OrderQuotationForPayment | null;
  fullPaymentNotified?: boolean;
  fullPaymentNotifiedAt?: Date | null;
  customer: OrderCustomerForPayment;
  items: OrderItemForPayment[];
  payments: PaymentRecord[];
}

export interface ApplyNotificationParams {
  orderId: string;
  orderCurrentStatus: OrderStatus;
  orderConfirmedAt: Date | null;
  payherePaymentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  statusCode: number;
  statusMessage: string | null;
  paymentMethodLabel: string | null;
  customPaymentId?: string;
  noteSuffix?: string;
}

export interface ApplyNotificationResult {
  payment: PaymentRecord;
  idempotent: boolean;
  orderConfirmed: boolean;
}

const mapPayment = (payment: {
  id: string;
  orderId: string;
  provider: string;
  payherePaymentId: string | null;
  amount: unknown;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusCode: number | null;
  statusMessage: string | null;
  referenceNumber: string | null;
  paidAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): PaymentRecord => ({
  id: payment.id,
  orderId: payment.orderId,
  provider: payment.provider,
  payherePaymentId: payment.payherePaymentId,
  amount: Number(payment.amount),
  currency: payment.currency,
  method: payment.method,
  status: payment.status,
  statusCode: payment.statusCode,
  statusMessage: payment.statusMessage,
  referenceNumber: payment.referenceNumber,
  paidAt: payment.paidAt,
  notes: payment.notes,
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
});

export const findOrderForPayment = async (
  orderId: string,
): Promise<OrderForPayment | null> => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      orderType: true,
      status: true,
      deliveryMethod: true,
      deliveryAddress: true,
      deliveryPhone: true,
      deliveryDate: true,
      deliveryFee: true,
      subtotal: true,
      discountAmount: true,
      totalAmount: true,
      confirmedAt: true,
      customDescription: true,
      quotation: {
        select: {
          id: true,
          quotationNumber: true,
          status: true,
          totalQuotedPrice: true,
        },
      },
      statusHistory: {
        where: { note: { startsWith: "[FULL_PAYMENT_NOTIFIED]" } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
        },
      },
      items: {
        select: {
          id: true,
          productId: true,
          itemName: true,
          quantity: true,
          unitPrice: true,
          subtotal: true,
        },
        orderBy: { id: "asc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order) return null;

  return {
    ...order,
    deliveryFee: Number(order.deliveryFee),
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    totalAmount: Number(order.totalAmount),
    quotation: order.quotation
      ? {
          ...order.quotation,
          totalQuotedPrice: Number(order.quotation.totalQuotedPrice),
        }
      : null,
    fullPaymentNotified: order.statusHistory.length > 0,
    fullPaymentNotifiedAt: order.statusHistory[0]?.createdAt ?? null,
    items: order.items.map((item) => ({
      ...item,
      unitPrice: Number(item.unitPrice),
      subtotal: Number(item.subtotal),
    })),
    payments: order.payments.map(mapPayment),
  };
};

export const findOrdersForCustomer = async (
  customerId: string,
): Promise<OrderForPayment[]> => {
  const orders = await prisma.order.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      orderType: true,
      status: true,
      deliveryMethod: true,
      deliveryAddress: true,
      deliveryPhone: true,
      deliveryDate: true,
      deliveryFee: true,
      subtotal: true,
      discountAmount: true,
      totalAmount: true,
      confirmedAt: true,
      customDescription: true,
      quotation: {
        select: {
          id: true,
          quotationNumber: true,
          status: true,
          totalQuotedPrice: true,
        },
      },
      statusHistory: {
        where: { note: { startsWith: "[FULL_PAYMENT_NOTIFIED]" } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
      customer: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
        },
      },
      items: {
        select: {
          id: true,
          productId: true,
          itemName: true,
          quantity: true,
          unitPrice: true,
          subtotal: true,
        },
        orderBy: { id: "asc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return orders.map((order) => ({
    ...order,
    deliveryFee: Number(order.deliveryFee),
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    totalAmount: Number(order.totalAmount),
    quotation: order.quotation
      ? {
          ...order.quotation,
          totalQuotedPrice: Number(order.quotation.totalQuotedPrice),
        }
      : null,
    fullPaymentNotified: order.statusHistory.length > 0,
    fullPaymentNotifiedAt: order.statusHistory[0]?.createdAt ?? null,
    items: order.items.map((item) => ({
      ...item,
      unitPrice: Number(item.unitPrice),
      subtotal: Number(item.subtotal),
    })),
    payments: order.payments.map(mapPayment),
  }));
};

export const createOrReusePendingPayHerePayment = async (params: {
  orderId: string;
  amount: number;
  currency: string;
}): Promise<PaymentRecord> => {
  const existingPending = await prisma.payment.findFirst({
    where: {
      orderId: params.orderId,
      provider: "PAYHERE",
      status: "PENDING",
    },
    orderBy: { createdAt: "desc" },
  });

  if (existingPending && Number(existingPending.amount) === params.amount) {
    return mapPayment(existingPending);
  }

  const created = await prisma.payment.create({
    data: {
      orderId: params.orderId,
      provider: "PAYHERE",
      amount: params.amount,
      currency: params.currency,
      method: "ONLINE",
      status: "PENDING",
      notes: "PayHere checkout session initialized",
    },
  });

  return mapPayment(created);
};

export const applyPayHereNotification = async (
  params: ApplyNotificationParams,
): Promise<ApplyNotificationResult> => {
  return prisma.$transaction(async (tx) => {
    const candidatePayments = await tx.payment.findMany({
      where: {
        OR: [
          { payherePaymentId: params.payherePaymentId },
          { orderId: params.orderId, status: "PAID" },
          ...(params.customPaymentId
            ? [{ id: params.customPaymentId, orderId: params.orderId }]
            : []),
          { orderId: params.orderId, provider: "PAYHERE", status: "PENDING" },
        ],
      },
      orderBy: { createdAt: "desc" },
    });

    const existingByPayHereId = candidatePayments.find(
      (p) => p.payherePaymentId === params.payherePaymentId,
    );

    if (existingByPayHereId) {
      if (existingByPayHereId.status === params.status) {
        return {
          payment: mapPayment(existingByPayHereId),
          idempotent: true,
          orderConfirmed: false,
        };
      }

      if (
        (existingByPayHereId.status === "PAID" ||
          existingByPayHereId.status === "PARTIAL") &&
        params.status !== "REFUNDED"
      ) {
        return {
          payment: mapPayment(existingByPayHereId),
          idempotent: true,
          orderConfirmed: false,
        };
      }
    }

    const existingPaidOrderPayment = candidatePayments.find(
      (p) => p.orderId === params.orderId && p.status === "PAID",
    );

    if (existingPaidOrderPayment && params.status !== "REFUNDED") {
      return {
        payment: mapPayment(existingPaidOrderPayment),
        idempotent: true,
        orderConfirmed: false,
      };
    }

    let targetPayment =
      existingByPayHereId ??
      (params.customPaymentId
        ? candidatePayments.find(
            (p) => p.id === params.customPaymentId && p.orderId === params.orderId,
          )
        : undefined) ??
      candidatePayments.find(
        (p) =>
          p.orderId === params.orderId &&
          p.provider === "PAYHERE" &&
          p.status === "PENDING",
      );

    const noteParts = [
      `PayHere ${params.paymentMethodLabel || "ONLINE"}`,
      `status_code=${params.statusCode}`,
    ];
    if (params.noteSuffix) {
      noteParts.push(params.noteSuffix);
    }
    if (params.statusMessage) {
      noteParts.push(params.statusMessage);
    }

    const updateData = {
      provider: "PAYHERE",
      payherePaymentId: params.payherePaymentId,
      referenceNumber: params.payherePaymentId,
      amount: params.amount,
      currency: params.currency,
      method: "ONLINE" as PaymentMethod,
      status: params.status,
      statusCode: params.statusCode,
      statusMessage: params.statusMessage,
      paidAt:
        params.status === "PAID" || params.status === "PARTIAL"
          ? (targetPayment?.paidAt ?? new Date())
          : targetPayment?.paidAt ?? null,
      notes: noteParts.join(" | "),
    };

    if (targetPayment) {
      targetPayment = await tx.payment.update({
        where: { id: targetPayment.id },
        data: updateData,
      });
    } else {
      targetPayment = await tx.payment.create({
        data: {
          orderId: params.orderId,
          ...updateData,
        },
      });
    }

    let orderConfirmed = false;
    if (
      (params.status === "PAID" || params.status === "PARTIAL") &&
      (params.orderCurrentStatus === "PENDING_REVIEW" ||
        params.orderCurrentStatus === "QUOTED")
    ) {
      await tx.order.update({
        where: { id: params.orderId },
        data: {
          status: "CONFIRMED",
          confirmedAt: params.orderConfirmedAt ?? new Date(),
          statusHistory: {
            create: {
              status: "CONFIRMED",
              note:
                params.status === "PARTIAL"
                  ? `50% advance payment verified via PayHere (Ref: ${params.payherePaymentId})`
                  : `Online payment verified via PayHere (Ref: ${params.payherePaymentId})`,
            },
          },
        },
      });

      orderConfirmed = true;
    } else if (
      params.status === "PAID" &&
      params.orderCurrentStatus !== "PENDING_REVIEW" &&
      params.orderCurrentStatus !== "QUOTED"
    ) {
      await tx.orderStatusHistory.create({
        data: {
          orderId: params.orderId,
          status: params.orderCurrentStatus,
          note: `Remaining balance payment verified via PayHere (Ref: ${params.payherePaymentId})`,
        },
      });
    }

    return {
      payment: mapPayment(targetPayment),
      idempotent: false,
      orderConfirmed,
    };
  });
};

export interface CreateDemoOrderCustomerInput {
  id: string;
  phone: string | null;
  address: string | null;
}

export const createDemoOrderForCustomer = async (
  customer: CreateDemoOrderCustomerInput,
): Promise<OrderForPayment> => {
  return prisma.$transaction(async (tx) => {
    const cake = await tx.product.upsert({
      where: { slug: "demo-chocolate-fudge-cake" },
      update: {},
      create: {
        name: "Signature Chocolate Fudge Cake (1kg)",
        slug: "demo-chocolate-fudge-cake",
        description:
          "Rich homemade dark chocolate sponge layered with silky fudge ganache.",
        category: "Cakes",
        unit: "cake",
        sellingPrice: 2500.0,
        estimatedCost: 1450.0,
        isAvailable: true,
      },
    });

    const cupcakes = await tx.product.upsert({
      where: { slug: "demo-vanilla-butter-cupcakes" },
      update: {},
      create: {
        name: "Classic Vanilla Butter Cupcakes",
        slug: "demo-vanilla-butter-cupcakes",
        description:
          "Soft butter cupcakes topped with swirled vanilla buttercream.",
        category: "Cupcakes",
        unit: "piece",
        sellingPrice: 450.0,
        estimatedCost: 230.0,
        isAvailable: true,
      },
    });

    const cakeUnitPrice = Number(cake.sellingPrice);
    const cakeUnitCost = Number(cake.estimatedCost);
    const cupcakeQty = 2;
    const cupcakeUnitPrice = Number(cupcakes.sellingPrice);
    const cupcakeUnitCost = Number(cupcakes.estimatedCost);

    const cakeSubtotal = Number((cakeUnitPrice * 1).toFixed(2));
    const cupcakeSubtotal = Number((cupcakeUnitPrice * cupcakeQty).toFixed(2));
    const subtotal = Number((cakeSubtotal + cupcakeSubtotal).toFixed(2));
    const deliveryFee = 350.0;
    const totalAmount = Number((subtotal + deliveryFee).toFixed(2));
    const estimatedCost = Number(
      (cakeUnitCost + cupcakeUnitCost * cupcakeQty).toFixed(2),
    );
    const estimatedProfit = Number((subtotal - estimatedCost).toFixed(2));

    const suffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
    const orderNumber = `ORD-DEMO-${suffix}`;

    const created = await tx.order.create({
      data: {
        orderNumber,
        customerId: customer.id,
        orderType: "STANDARD",
        status: "PENDING_REVIEW",
        deliveryMethod: "PICKME_FLASH",
        deliveryAddress: customer.address || "No. 1, Galle Road, Colombo 03",
        deliveryPhone: customer.phone || "+94771234567",
        deliveryFee,
        subtotal,
        discountAmount: 0,
        totalAmount,
        estimatedCost,
        estimatedProfit,
        customerNotes: "Sandbox demo order for PayHere checkout testing",
        items: {
          create: [
            {
              productId: cake.id,
              itemName: cake.name,
              quantity: 1,
              unitPrice: cakeUnitPrice,
              estimatedUnitCost: cakeUnitCost,
              subtotal: cakeSubtotal,
            },
            {
              productId: cupcakes.id,
              itemName: cupcakes.name,
              quantity: cupcakeQty,
              unitPrice: cupcakeUnitPrice,
              estimatedUnitCost: cupcakeUnitCost,
              subtotal: cupcakeSubtotal,
            },
          ],
        },
        statusHistory: {
          create: {
            status: "PENDING_REVIEW",
            note: "Demo order created for PayHere sandbox checkout",
            changedById: customer.id,
          },
        },
      },
      select: {
        id: true,
        orderNumber: true,
        customerId: true,
        orderType: true,
        status: true,
        deliveryMethod: true,
        deliveryAddress: true,
        deliveryPhone: true,
        deliveryDate: true,
        deliveryFee: true,
        subtotal: true,
        discountAmount: true,
        totalAmount: true,
        confirmedAt: true,
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
          },
        },
        items: {
          select: {
            id: true,
            productId: true,
            itemName: true,
            quantity: true,
            unitPrice: true,
            subtotal: true,
          },
          orderBy: { id: "asc" },
        },
        payments: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return {
      ...created,
      deliveryFee: Number(created.deliveryFee),
      subtotal: Number(created.subtotal),
      discountAmount: Number(created.discountAmount),
      totalAmount: Number(created.totalAmount),
      items: created.items.map((item) => ({
        ...item,
        unitPrice: Number(item.unitPrice),
        subtotal: Number(item.subtotal),
      })),
      payments: created.payments.map(mapPayment),
    };
  });
};

export interface AdminPaymentOrderItem {
  id: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface AdminPaymentRecord extends PaymentRecord {
  order: {
    id: string;
    orderNumber: string;
    orderType: OrderType;
    status: OrderStatus;
    deliveryMethod: DeliveryMethod;
    subtotal: number;
    deliveryFee: number;
    discountAmount: number;
    totalAmount: number;
    customer: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
    };
    items: AdminPaymentOrderItem[];
  };
}

export interface AdminPaymentSummary {
  totalPayments: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  cancelledCount: number;
  refundedCount: number;
  partialCount: number;
  totalPaidAmount: number;
  totalPendingAmount: number;
}

export interface AdminPaymentListQuery {
  status?: PaymentStatus;
  method?: PaymentMethod;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminPaymentListResult {
  items: AdminPaymentRecord[];
  summary: AdminPaymentSummary;
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export const findAdminPayments = async (
  query: AdminPaymentListQuery = {},
): Promise<AdminPaymentListResult> => {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 25;
  const skip = (page - 1) * pageSize;

  const where: Prisma.PaymentWhereInput = {};
  if (query.status) {
    where.status = query.status;
  }
  if (query.method) {
    where.method = query.method;
  }
  if (query.q) {
    const search = query.q.trim();
    if (search.length > 0) {
      where.OR = [
        { payherePaymentId: { contains: search, mode: "insensitive" } },
        { referenceNumber: { contains: search, mode: "insensitive" } },
        { notes: { contains: search, mode: "insensitive" } },
        { order: { orderNumber: { contains: search, mode: "insensitive" } } },
        {
          order: {
            customer: { name: { contains: search, mode: "insensitive" } },
          },
        },
        {
          order: {
            customer: { phone: { contains: search, mode: "insensitive" } },
          },
        },
        {
          order: {
            customer: { email: { contains: search, mode: "insensitive" } },
          },
        },
      ];
    }
  }

  const [payments, totalItems, groupedSummary] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [
        { paidAt: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            orderType: true,
            status: true,
            deliveryMethod: true,
            subtotal: true,
            deliveryFee: true,
            discountAmount: true,
            totalAmount: true,
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
            items: {
              select: {
                id: true,
                itemName: true,
                quantity: true,
                unitPrice: true,
                subtotal: true,
              },
              orderBy: { id: "asc" },
            },
          },
        },
      },
    }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);

  const summary: AdminPaymentSummary = {
    totalPayments: 0,
    paidCount: 0,
    pendingCount: 0,
    failedCount: 0,
    cancelledCount: 0,
    refundedCount: 0,
    partialCount: 0,
    totalPaidAmount: 0,
    totalPendingAmount: 0,
  };

  for (const row of groupedSummary) {
    const count =
      typeof row._count === "object" && row._count !== null
        ? (row._count._all ?? 0)
        : 0;
    const sumAmount = Number(row._sum?.amount ?? 0);
    summary.totalPayments += count;

    switch (row.status) {
      case "PAID":
        summary.paidCount = count;
        summary.totalPaidAmount = sumAmount;
        break;
      case "PENDING":
        summary.pendingCount = count;
        summary.totalPendingAmount = sumAmount;
        break;
      case "FAILED":
        summary.failedCount = count;
        break;
      case "CANCELLED":
        summary.cancelledCount = count;
        break;
      case "REFUNDED":
        summary.refundedCount = count;
        break;
      case "PARTIAL":
        summary.partialCount = count;
        break;
    }
  }

  return {
    items: payments.map((payment) => ({
      ...mapPayment(payment),
      order: {
        id: payment.order.id,
        orderNumber: payment.order.orderNumber,
        orderType: payment.order.orderType,
        status: payment.order.status,
        deliveryMethod: payment.order.deliveryMethod,
        subtotal: Number(payment.order.subtotal),
        deliveryFee: Number(payment.order.deliveryFee),
        discountAmount: Number(payment.order.discountAmount),
        totalAmount: Number(payment.order.totalAmount),
        customer: payment.order.customer,
        items: payment.order.items.map((item) => ({
          ...item,
          unitPrice: Number(item.unitPrice),
          subtotal: Number(item.subtotal),
        })),
      },
    })),
    summary,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / pageSize)),
    },
  };
};
