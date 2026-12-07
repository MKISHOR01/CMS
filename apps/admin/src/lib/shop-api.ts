import { ApiError, callAsVisitor, customerToken } from './account-api';
export { customerToken };
/** Kept under its old name: shop pages catch ShopError. */
export const ShopError = ApiError;
export type ShopError = ApiError;
/** Calls the shop API as the signed-in customer (if any). A 401 signs the customer out. */
export const shopApi = <T = any>(path: string, opts: { method?: string; body?: unknown } = {}) => callAsVisitor<T>('/shop', path, opts);
