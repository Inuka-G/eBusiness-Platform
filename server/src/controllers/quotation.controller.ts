import type { Request, Response } from "express";
import {
  QuotationServiceError,
  createCustomOrderRequest,
  getAdminCustomOrders,
  getCustomerCustomOrders,
  getQuotationIngredients,
  notifyCustomOrderFullPayment,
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
    res.json({ success: true, data: await sendQuotation(routeParam(req.params.quotationId)) });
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

export const requestCustomOrderFullPayment = async (req: Request, res: Response) => {
  try {
    const data = await notifyCustomOrderFullPayment(
      routeParam(req.params.orderId),
      req.user!.id,
    );
    res.json({ success: true, data });
  } catch (error) { handleError(res, error); }
};
