import { ApiError, callAsVisitor, customerToken } from '../account';
export { customerToken };
/** Kept under its old name: shop screens catch ShopError. */
export const ShopError = ApiError;
export type ShopError = ApiError;
/** Calls the shop API as the signed-in customer (if any). */
export const shopApi = <T = any>(path: string, opts: { method?: string; body?: unknown } = {}) => callAsVisitor<T>('/shop', path, opts);
