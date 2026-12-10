import type { Request, Response } from "express";
import {
  confirmOrderDelivered,
  DeliveryServiceError,
  listPaidDeliveryOrders,
  parseDeliveryQuery,
} from "../services/delivery.service.js";

export function createDeliveryController(deps: {
  listPaidOrders?: typeof listPaidDeliveryOrders;
  confirmDelivered?: typeof confirmOrderDelivered;
} = {}) {
  const listPaidOrders = deps.listPaidOrders ?? listPaidDeliveryOrders;
  const confirmDelivered = deps.confirmDelivered ?? confirmOrderDelivered;

  const listPaidDeliveryOrdersHandler = async (req: Request, res: Response) => {
    try {
      const query = parseDeliveryQuery(req.query as Record<string, unknown>);
      const data = await listPaidOrders(query);
      res.status(200).json({ success: true, data });
    } catch (error) {
      if (error instanceof DeliveryServiceError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
        return;
      }
      console.error("Failed to list paid delivery orders:", error);
      res.status(500).json({
        success: false,
        message: "Failed to load paid delivery orders",
      });
    }
  };

  const confirmOrderDeliveredHandler = async (
    req: Request<{ id: string }>,
    res: Response,
  ) => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const data = await confirmDelivered(req.params.id, req.user.id);
      res.status(200).json({ success: true, data });
    } catch (error) {
      if (error instanceof DeliveryServiceError) {
        res.status(error.statusCode).json({
          success: false,
          message: error.message,
        });
        return;
      }
      console.error("Failed to confirm order delivery:", error);
      res.status(500).json({
        success: false,
        message: "Failed to confirm order delivery",
      });
    }
  };

  return {
    listPaidDeliveryOrdersHandler,
    confirmOrderDeliveredHandler,
  };
}

const defaultController = createDeliveryController();

export const listPaidDeliveryOrdersHandler =
  defaultController.listPaidDeliveryOrdersHandler;
export const confirmOrderDeliveredHandler =
  defaultController.confirmOrderDeliveredHandler;
