"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettings = exports.getSettings = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const getBranchId = (req) => Number(req.headers['x-branch-id']) || 1;
const getSettings = async (req, res) => {
    try {
        const branchId = getBranchId(req);
        let settings = await prisma_1.default.companySettings.findFirst({ where: { branchId } });
        if (!settings) {
            settings = await prisma_1.default.companySettings.create({ data: { name: 'My Company', branchId } });
        }
        // If this branch has no logo, fall back to any branch that has one
        if (!settings.logo) {
            const all = await prisma_1.default.companySettings.findMany({ select: { logo: true } });
            const fallbackLogo = all.find(s => s.logo && s.logo.length > 0)?.logo;
            if (fallbackLogo)
                settings.logo = fallbackLogo;
        }
        res.json(settings);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getSettings = getSettings;
const updateSettings = async (req, res) => {
    try {
        const branchId = getBranchId(req);
        const { name, address, phone, email, website, taxNumber, currency, currencySymbol, financialYearStart, logo, proprietorSignature, proprietorName, proprietorRole, managerSignature, managerName, managerRole, sigCompanyName } = req.body;
        let settings = await prisma_1.default.companySettings.findFirst({ where: { branchId } });
        const data = { name, address, phone, email, website, taxNumber, currency, currencySymbol, financialYearStart };
        if (logo !== undefined)
            data.logo = logo;
        if (proprietorSignature !== undefined)
            data.proprietorSignature = proprietorSignature;
        if (proprietorName !== undefined)
            data.proprietorName = proprietorName;
        if (proprietorRole !== undefined)
            data.proprietorRole = proprietorRole;
        if (managerSignature !== undefined)
            data.managerSignature = managerSignature;
        if (managerName !== undefined)
            data.managerName = managerName;
        if (managerRole !== undefined)
            data.managerRole = managerRole;
        if (sigCompanyName !== undefined)
            data.sigCompanyName = sigCompanyName;
        if (!settings) {
            settings = await prisma_1.default.companySettings.create({ data: { ...data, branchId } });
        }
        else {
            settings = await prisma_1.default.companySettings.update({ where: { id: settings.id }, data });
        }
        res.json(settings);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.updateSettings = updateSettings;
