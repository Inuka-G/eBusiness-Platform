import type { Request, Response } from "express";
import {
  payHereService,
  PayHereServiceError,
} from "../services/payhere.service.js";
import logger from "../utils/logger.js";
import {
  PaymentValidationError,
  validateAdminPaymentsQuery,
  validateConfirmClientPaymentInput,
  validateCreatePaymentInput,
  validateOrderIdParam,
  validatePayHereNotifyInput,
} from "../validators/payment.validator.js";

const handlePaymentError = (
  res: Response,
  error: unknown,
  scope: string,
  fallbackMessage: string,
): void => {
  if (error instanceof PaymentValidationError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  if (error instanceof PayHereServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  logger.error(scope, fallbackMessage, { error });
  res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

export const createPaymentController = (
  service: Pick<
    typeof payHereService,
    | "createPaymentSession"
    | "handleNotification"
    | "confirmClientPayment"
    | "getOrderPaymentStatus"
    | "listCustomerOrdersForCheckout"
    | "createSandboxDemoOrder"
    | "listAdminPayments"
  > = payHereService,
) => {
  const createPayment = async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const input = validateCreatePaymentInput(req.body);
      const session = await service.createPaymentSession(req.user, input);

      res.status(200).json({
        success: true,
        data: session,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.create",
        "Failed to create payment session",
      );
    }
  };

  const handlePayHereNotify = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      const payload = validatePayHereNotifyInput(req.body);
      const result = await service.handleNotification(payload);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.notify",
        "Failed to process PayHere payment notification",
      );
    }
  };

  const confirmClientPayment = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const input = validateConfirmClientPaymentInput(req.body);
      const status = await service.confirmClientPayment(req.user, input);

      res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.confirm",
        "Failed to confirm payment",
      );
    }
  };

  const getPaymentStatus = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const orderId = validateOrderIdParam(req.params.orderId);
      const status = await service.getOrderPaymentStatus(req.user, orderId);

      res.status(200).json({
        success: true,
        data: status,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.status",
        "Failed to retrieve payment status",
      );
    }
  };

  const listOrdersForCheckout = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const orders = await service.listCustomerOrdersForCheckout(req.user);
      res.status(200).json({
        success: true,
        data: orders,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.orders",
        "Failed to list customer orders",
      );
    }
  };

  const createDemoOrder = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const order = await service.createSandboxDemoOrder(req.user);
      res.status(201).json({
        success: true,
        data: order,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.demoOrder",
        "Failed to create demo order",
      );
    }
  };

  const listAdminPayments = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const query = validateAdminPaymentsQuery(req.query);
      const result = await service.listAdminPayments(req.user, query);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      handlePaymentError(
        res,
        error,
        "payment.controller.adminList",
        "Failed to list payment records",
      );
    }
  };

  return {
    createPayment,
    handlePayHereNotify,
    confirmClientPayment,
    getPaymentStatus,
    listOrdersForCheckout,
    createDemoOrder,
    listAdminPayments,
  };
};

export const {
  createPayment,
  handlePayHereNotify,
  confirmClientPayment,
  getPaymentStatus,
  listOrdersForCheckout,
  createDemoOrder,
  listAdminPayments,
} = createPaymentController();
