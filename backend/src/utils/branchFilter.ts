import { AuthRequest } from '../middleware/auth';

/**
 * Returns a Prisma `where` fragment that filters by branchId.
 * - ADMIN (no branchId, no branchIds): returns {} → no filter → sees ALL branches
 * - Multi-branch user (branchIds array): returns { branchId: { in: branchIds } }
 * - Single-branch user (branchId): returns { branchId }
 */
export const getBranchFilter = (req: AuthRequest): { branchId?: number | { in: number[] } } => {
  const { branchId, branchIds } = req.user ?? {};

  // Multi-branch: has branchIds array with items
  if (branchIds && branchIds.length > 0) {
    if (branchIds.length === 1) return { branchId: branchIds[0] };
    return { branchId: { in: branchIds } };
  }

  // Single-branch legacy
  if (branchId) return { branchId };

  // ADMIN: no filter
  return {};
};

/**
 * Returns the branchId to use when creating a record.
 * - ADMIN can specify branchId in body; falls back to 1 (Main Branch)
 * - Multi-branch user: use first branchId, or body override if valid
 * - Single-branch user: always use their assigned branchId
 */
export const getCreateBranchId = (req: AuthRequest): number => {
  const { branchId, branchIds } = req.user ?? {};

  // Single-branch legacy
  if (branchId) return branchId;

  // Multi-branch: if body specifies a branchId that the user has access to, use it
  if (branchIds && branchIds.length > 0) {
    const bodyBranchId = Number(req.body.branchId);
    if (bodyBranchId && branchIds.includes(bodyBranchId)) return bodyBranchId;
    return branchIds[0]; // default to first branch
  }

  // ADMIN: use branchId from body if provided, else default to 1
  return Number(req.body.branchId) || 1;
};
