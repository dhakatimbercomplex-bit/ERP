"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCreateBranchId = exports.getBranchFilter = void 0;
/**
 * Returns a Prisma `where` fragment that filters by branchId.
 * - ADMIN (no branchId, no branchIds): returns {} → no filter → sees ALL branches
 * - Multi-branch user (branchIds array): returns { branchId: { in: branchIds } }
 * - Single-branch user (branchId): returns { branchId }
 */
const getBranchFilter = (req) => {
    const { branchId, branchIds, role } = req.user ?? {};
    // ADMIN with x-branch-id header → show only that branch
    if (role === 'ADMIN') {
        const headerBranch = Number(req.headers['x-branch-id']);
        if (headerBranch > 0)
            return { branchId: headerBranch };
        return {}; // no header → sees ALL
    }
    // Multi-branch: has branchIds array with items
    if (branchIds && branchIds.length > 0) {
        if (branchIds.length === 1)
            return { branchId: branchIds[0] };
        return { branchId: { in: branchIds } };
    }
    // Single-branch legacy
    if (branchId)
        return { branchId };
    return {};
};
exports.getBranchFilter = getBranchFilter;
/**
 * Returns the branchId to use when creating a record.
 * - ADMIN can specify branchId in body; falls back to 1 (Main Branch)
 * - Multi-branch user: use first branchId, or body override if valid
 * - Single-branch user: always use their assigned branchId
 */
const getCreateBranchId = (req) => {
    const { branchId, branchIds, role } = req.user ?? {};
    // ADMIN: x-branch-id header takes priority, then body, then default 1
    if (role === 'ADMIN') {
        const headerBranch = Number(req.headers['x-branch-id']);
        if (headerBranch > 0)
            return headerBranch;
        return Number(req.body.branchId) || 1;
    }
    // Single-branch legacy
    if (branchId)
        return branchId;
    // Multi-branch
    if (branchIds && branchIds.length > 0) {
        const bodyBranchId = Number(req.body.branchId);
        if (bodyBranchId && branchIds.includes(bodyBranchId))
            return bodyBranchId;
        return branchIds[0];
    }
    return Number(req.body.branchId) || 1;
};
exports.getCreateBranchId = getCreateBranchId;
