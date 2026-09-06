import { Request, Response } from 'express';
import prisma from '../lib/prisma';

export const getSettings = async (_req: Request, res: Response): Promise<void> => {
  try {
    let settings = await prisma.companySettings.findFirst();
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: { name: 'My Company' },
      });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};

export const updateSettings = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, address, phone, email, website, taxNumber, currency, currencySymbol, financialYearStart } = req.body;
    let settings = await prisma.companySettings.findFirst();
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: { name, address, phone, email, website, taxNumber, currency, currencySymbol, financialYearStart },
      });
    } else {
      settings = await prisma.companySettings.update({
        where: { id: settings.id },
        data: { name, address, phone, email, website, taxNumber, currency, currencySymbol, financialYearStart },
      });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
