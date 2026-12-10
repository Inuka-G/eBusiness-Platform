import type { Request, Response } from "express";
import { notifyCustomer } from "../modules/notifications/notification.service.js";
import {
  QuotationServiceError,
  createCustomOrderRequest,
  getAdminCustomOrders,
  getCustomerCustomOrders,
  getQuotationIngredients,
  respondToQuotation,
  saveQuotation,
  sendQuotation,
} from "../services/quotation.service.js";

const handleError = (res: Response, error: unknown) => {
  if (error instanceof QuotationServiceError) {
    res.status(error.statusCode).json({ success: false, message: error.message });
    return;
  }
  console.error("Quotation error:", error);
  res.status(500).json({ success: false, message: "Failed to process customized order" });
};

const routeParam = (value: string | string[]): string =>
  Array.isArray(value) ? value[0] : value;

export const createRequest = async (req: Request, res: Response) => {
  try {
    const data = await createCustomOrderRequest(req.user!.id, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) { handleError(res, error); }
};

export const customerRequests = async (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: await getCustomerCustomOrders(req.user!.id) });
  } catch (error) { handleError(res, error); }
};

export const adminRequests = async (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: await getAdminCustomOrders() });
  } catch (error) { handleError(res, error); }
};

export const ingredients = async (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: await getQuotationIngredients() });
  } catch (error) { handleError(res, error); }
};

export const upsertQuotation = async (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: await saveQuotation(routeParam(req.params.orderId), req.body) });
  } catch (error) { handleError(res, error); }
};

export const markQuotationSent = async (req: Request, res: Response) => {
  try {
    const data = await sendQuotation(routeParam(req.params.quotationId));

    if (data?.customer?.email && data.quotation) {
      void notifyCustomer({
        type: "QUOTATION_SENT",
        recipientEmail: data.customer.email,
        customerName: data.customer.name,
        subject: `Your custom quotation - ${data.quotation.quotationNumber}`,
        message: `Your custom quotation ${data.quotation.quotationNumber} is ready. The quoted total is LKR ${data.quotation.totalQuotedPrice.toFixed(2)}. Please visit Hasi's Home Made to review your quotation.`,
      }).catch((error: unknown) => {
        console.error("Quotation notification failed:", error);
      });
    }

    res.json({ success: true, data });
  } catch (error) { handleError(res, error); }
};

export const customerResponse = async (req: Request, res: Response) => {
  try {
    const action = String(req.body.action ?? "").toUpperCase();
    if (!(["ACCEPT", "REJECT", "REVISION"] as string[]).includes(action)) {
      throw new QuotationServiceError("Invalid quotation response");
    }
    const data = await respondToQuotation(
      req.user!.id,
      routeParam(req.params.quotationId),
      action as "ACCEPT" | "REJECT" | "REVISION",
      req.body.revisionMessage,
    );
    res.json({ success: true, data });
  } catch (error) { handleError(res, error); }
};

