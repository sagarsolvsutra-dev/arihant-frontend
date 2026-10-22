// API Configuration - Backend connection
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export const API_ENDPOINTS = {
  // Auth
  LOGIN: `${API_BASE_URL}/auth/login`,
  REGISTER: `${API_BASE_URL}/auth/register`,
  ME: `${API_BASE_URL}/auth/me`,
  LOGOUT: `${API_BASE_URL}/auth/logout`,
  FORGOT_PASSWORD: `${API_BASE_URL}/auth/forgot-password`,
  RESET_PASSWORD: `${API_BASE_URL}/auth/reset-password`,
  PROFILE: `${API_BASE_URL}/auth/profile`,
  UPDATE_PASSWORD: `${API_BASE_URL}/auth/password`,

  // Companies
  COMPANIES: `${API_BASE_URL}/companies`,
  CREATE_COMPANY: `${API_BASE_URL}/companies`,

  // Users
  USERS: `${API_BASE_URL}/users`,

  // Dashboard
  DASHBOARD: `${API_BASE_URL}/dashboard`,

  // Notifications (header bell)
  NOTIFICATIONS: `${API_BASE_URL}/notifications`,

  // Masters
  GODOWNS: `${API_BASE_URL}/godowns`,
  GODOWN_GROUPS: `${API_BASE_URL}/godown-groups`,
  ITEMS: `${API_BASE_URL}/items`,
  HSN: `${API_BASE_URL}/hsn`,
  CUSTOMERS: `${API_BASE_URL}/customers`,
  SUPPLIERS: `${API_BASE_URL}/suppliers`,
  SALESMEN: `${API_BASE_URL}/salesmen`,
  SCHEMES: `${API_BASE_URL}/schemes`,
  ITEM_NAMES: `${API_BASE_URL}/item-names`,
  ITEM_SUB_GROUPS: `${API_BASE_URL}/item-sub-groups`,
  CUSTOMER_GROUPS: `${API_BASE_URL}/customer-groups`,
  SUPPLIER_GROUPS: `${API_BASE_URL}/supplier-groups`,
  OPENING_BILLS: `${API_BASE_URL}/opening-bills`,

  // Sales
  SALES: `${API_BASE_URL}/sales`,
  SALE_RETURNS: `${API_BASE_URL}/sale-returns`,

  // Purchase
  PURCHASES: `${API_BASE_URL}/purchases`,
  PURCHASE_RETURNS: `${API_BASE_URL}/purchase-returns`,

  // Inventory
  STOCK: `${API_BASE_URL}/stock`,
  STOCK_TRANSFERS: `${API_BASE_URL}/stock-transfers`,
  EXPORT_LIST: `${API_BASE_URL}/export-list`,

  // Accounts
  ACCOUNTS: `${API_BASE_URL}/accounts`,
  BANK_ACCOUNTS: `${API_BASE_URL}/bank-accounts`,
  PAYMENTS: `${API_BASE_URL}/payments`,
  ACCOUNT_GROUPS: `${API_BASE_URL}/account-groups`,
  NARRATIONS: `${API_BASE_URL}/narrations`,
  GST_LOOKUP: `${API_BASE_URL}/gst/lookup`,

  // Reports
  REPORTS: `${API_BASE_URL}/reports`,
};

export default API_BASE_URL;