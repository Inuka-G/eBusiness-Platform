# Hasi's Home Made – eBusiness Platform

A web-based eBusiness system proposed for **Hasi's Home Made**, a small home-based food business. The platform enables customers to place orders online while giving the business owner a centralised dashboard to manage orders, customers, products, ingredient inventory, costing, payments, and financial reporting.

This project is based on a strategic report prepared by **Group 02, University of Moratuwa**, for the module **Bachelor of Science (Hons) in Information Technology & Management**.

---

## 📌 Problem Statement

Hasi's Home Made currently operates manually:

- Orders are received via **WhatsApp, phone calls, and notebooks**.
- Financial records and product costing are not standardised.
- Ingredient prices fluctuate, making pricing and profit tracking difficult.
- Ingredient shortages and delivery coordination cause operational issues.
- Customer reach is limited mainly to relatives, friends, and known customers.
- Current order volume is approximately **3–5 orders per month**.
- Delivery relies mainly on **PickMe Flash**, with some owner-managed nearby deliveries.

These manual processes limit growth, reduce efficiency, and make it difficult to maintain consistent profitability.

---

## 🎯 Project Goals

- Increase monthly orders from **3–5 to 8–10 within 12 months**.
- Strengthen brand recognition and customer loyalty.
- Gradually expand cake varieties and selected products.
- Digitise order management, customer records, inventory, costing, and financial reporting.
- Maintain profitability through better ingredient cost monitoring and value-based pricing.
- Improve delivery coordination and customer communication.

---

## 💡 Proposed Solution

A **centralised web application** with two main interfaces:

### Customer-Facing Features

- Browse products.
- Place standard orders.
- Place customised orders.
- Provide delivery details.
- View transparent pricing and quotations.
- Make payments.
- Receive order updates.
- View product information and promotions.

### Owner / Admin Features

- Review and confirm incoming orders.
- Update order status.
- Manage customer details and order history.
- Manage products, prices, and product recipes/ingredient requirements.
- Record ingredient purchases, stock levels, purchase dates, and unit prices.
- View low-stock alerts.
- Reserve ingredients for confirmed orders and deduct actual usage after preparation.
- Calculate estimated ingredient costs for standard and customised products.
- Prepare quotations including ingredients, additional expenses, labour, and desired profit margin.
- Track sales, expenses, estimated profit, actual profit, and frequently ordered products.
- Access a management dashboard with financial and operational reports.

---

## 👥 Stakeholders

| Stakeholder              | Interaction with System                                  | Expected Benefit                            |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------- |
| **Customers**            | Browse, order, pay, receive updates                      | Convenient ordering and transparent pricing |
| **Business Owner**       | Manage orders, inventory, costing, finances              | Reduced manual work and better decisions    |
| **Ingredient Suppliers** | Owner-managed purchase communication and price recording | More organised purchasing                   |
| **Delivery Partners**    | Owner shares delivery details and coordinates collection | Clearer delivery coordination               |

> **Note:** Supplier and delivery coordination should initially remain **owner-managed**. Direct API integration with suppliers or delivery platforms is out of scope for the initial version.

---

## 🔄 Core Business Processes

### 1. Standard Food Ordering Process

Customer selects product → places order → owner reviews availability → confirms → payment → preparation → delivery → status updates.

### 2. Customised Food Ordering Process

Customer submits requirements → owner enters required ingredients/quantities → system estimates cost → owner adds expenses/labour/profit margin → quotation → confirmation.

### 3. Inventory Management Process

Record purchases → monitor stock → low-stock alerts → reserve ingredients on order confirmation → deduct actual usage after preparation → adjust stock on cancellation where applicable.

---

## 🔐 Non-Functional & Security Requirements

- Secure authentication and role-based access control.
- Regular backups.
- Appropriate data protection for customer and financial data.
- Simple, low-cost, maintainable implementation suitable for a small business.
- Mobile-friendly customer interface.
- Reliable order and financial record keeping.
- Practical risk monitoring for ingredient costs, stock, deliveries, and financial performance.

---

## ⚠️ Key Risks & Mitigations

| Risk                           | Mitigation                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------- |
| Ingredient price fluctuations  | Update purchase costs regularly and review product prices                         |
| Ingredient shortages           | Monitor stock, use low-stock alerts, identify alternative suppliers               |
| Delivery difficulties          | Schedule in advance, maintain alternative delivery arrangements, inform customers |
| Increasing competition         | Differentiate through homemade quality, taste, trust, and social media            |
| Financial losses               | Use sales, expense, and profit/loss reports to monitor performance                |
| Technology/data security risks | Secure authentication, access controls, backups, data protection                  |

---

## 📊 Success Metrics

- Monthly order volume.
- Number of new and returning customers.
- Customer satisfaction and reviews.
- Order processing time.
- Revenue and profitability.
- Estimated vs actual profit.
- Ingredient cost tracking accuracy.
- Stockout frequency and wastage reduction.

---

## 🛠️ Development Guidelines

- Treat this as a **small-business eBusiness platform**, not an enterprise ERP.
- Prioritise **simplicity, affordability, maintainability, and practical workflows**.
- Keep supplier and delivery integration **owner-managed** in the initial version.
- Support both **standard and customised order workflows**.
- Ensure product costing can be recalculated when ingredient prices change.
- Include dashboards for orders, sales, expenses, profit, popular products, and stock levels.
- Include low-stock alerts and ingredient reservation/deduction logic.
- Use secure authentication, access control, and backups.
- Design for mobile-friendly customer use.
- Do not invent unsupported advanced features such as multi-vendor marketplace, direct supplier APIs, or automated logistics integration unless explicitly requested.

---

## 🚫 Out of Scope (Initial Version)

- Direct supplier platform integration.
- Direct delivery partner API integration.
- Multi-vendor marketplace functionality.
- Enterprise-scale accounting or ERP features.
- Advanced AI/automation not described in the source report.

---

## 🏁 Expected Outcomes

- Increased customer reach and sales.
- Stronger market position through homemade quality and trust.
- Improved operational efficiency.
- Better financial management and pricing decisions.
- Improved customer satisfaction and repeat purchases.
- Sustainable, gradual business growth.

---

## 📄 License

This project is part of an academic strategic report. Please refer to the original report and the University of Moratuwa guidelines for usage and distribution.

---

## 📬 Contact

For questions or collaboration, please contact the project team:

- W. V. R. Udara (235112P)
- M. M. R. B. Kalhari (235060D)
- D. R. L. Wijetunge (235125H)
- W. R. A. I. N. Gunathilake (235041V)
- J. M. A. N. Jayamaha (235053J)
- K. M. A. Miyurangi (235076G)
- B. G. R. Dilsara (235030L)
- H. M. R. R. Narampanawa (235078N)

**Faculty of Information Technology**  
**University of Moratuwa**
