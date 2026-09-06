import { Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

const getNextNumber = async () => {
  const last = await prisma.deliveryNote.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.deliveryNumber.replace('DN-', '')) + 1 : 1;
  return `DN-${String(num).padStart(5, '0')}`;
};

export const nextNumber = async (_req: AuthRequest, res: Response): Promise<void> => {
  try { res.json({ number: await getNextNumber() }); }
  catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

const includeAll = {
  customer:     { select: { name: true, phone: true } },
  order:        { select: { orderNumber: true } },
  linkedOrders: { include: { order: { select: { id: true, orderNumber: true } } } },
  items:        { include: { item: { select: { name: true, unit: true, code: true } } } },
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const notes = await prisma.deliveryNote.findMany({
      where: { ...getBranchFilter(req) },
      include: includeAll,
      orderBy: { date: 'desc' },
    });
    res.json(notes);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const note = await prisma.deliveryNote.findUnique({
      where: { id: Number(req.params.id) },
      include: { ...includeAll, customer: true },
    });
    if (!note) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(note);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, customerId, orderIds, deliveryAddress, status, notes, items, deliveryNumber: customNum } = req.body;
    // orderIds: number[] (array of linked sales order IDs)
    const primaryOrderId = orderIds && orderIds.length > 0 ? Number(orderIds[0]) : null;
    const deliveryNumber = customNum || await getNextNumber();

    const note = await prisma.deliveryNote.create({
      data: {
        deliveryNumber,
        date:            new Date(date),
        customerId:      Number(customerId),
        orderId:         primaryOrderId,
        deliveryAddress: deliveryAddress || null,
        status:          status || 'Draft',
        notes:           notes || null,
        branchId:        getCreateBranchId(req),
        items: {
          create: items.map((i: any) => ({
            itemId:      Number(i.itemId),
            description: i.description || '',
            quantity:    Number(i.quantity),
          })),
        },
        linkedOrders: orderIds && orderIds.length > 0 ? {
          create: orderIds.map((oid: any) => ({ orderId: Number(oid) })),
        } : undefined,
      },
      include: includeAll,
    });
    res.status(201).json(note);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, customerId, orderIds, deliveryAddress, status, notes, items } = req.body;
    const id = Number(req.params.id);
    const primaryOrderId = orderIds && orderIds.length > 0 ? Number(orderIds[0]) : null;

    await prisma.deliveryNoteItem.deleteMany({ where: { deliveryNoteId: id } });
    await prisma.deliveryNoteOrder.deleteMany({ where: { deliveryNoteId: id } });

    const note = await prisma.deliveryNote.update({
      where: { id },
      data: {
        date:            new Date(date),
        customerId:      Number(customerId),
        orderId:         primaryOrderId,
        deliveryAddress: deliveryAddress || null,
        status:          status || 'Draft',
        notes:           notes || null,
        items: {
          create: items.map((i: any) => ({
            itemId:      Number(i.itemId),
            description: i.description || '',
            quantity:    Number(i.quantity),
          })),
        },
        linkedOrders: orderIds && orderIds.length > 0 ? {
          create: orderIds.map((oid: any) => ({ orderId: Number(oid) })),
        } : undefined,
      },
      include: includeAll,
    });
    res.json(note);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const note = await prisma.deliveryNote.findUnique({ where: { id } });
    if (!note) { res.status(404).json({ message: 'Not found' }); return; }
    await prisma.deliveryNote.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// POST /delivery-notes/:id/invoice  — create Sales Invoice from this delivery
export const createInvoice = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);

    const note = await prisma.deliveryNote.findUnique({
      where: { id },
      include: {
        items: { include: { item: { select: { name: true, unit: true } } } },
        order: { include: { items: { select: { itemId: true, unitPrice: true, discount: true } } } },
        linkedOrders: {
          include: {
            order: { include: { items: { select: { itemId: true, unitPrice: true, discount: true } } } },
          },
        },
      },
    });
    if (!note) { res.status(404).json({ message: 'Not found' }); return; }

    // Build item price map from all linked orders
    const priceMap: Record<number, { unitPrice: number; discount: number }> = {};
    note.order?.items.forEach((oi: any) => { priceMap[oi.itemId] = { unitPrice: oi.unitPrice, discount: oi.discount }; });
    note.linkedOrders.forEach((lo: any) => {
      lo.order?.items.forEach((oi: any) => {
        if (!priceMap[oi.itemId]) priceMap[oi.itemId] = { unitPrice: oi.unitPrice, discount: oi.discount };
      });
    });

    // Build invoice line items
    const invoiceItems = note.items.map((di: any) => {
      const p     = priceMap[di.itemId] || { unitPrice: 0, discount: 0 };
      const total = Math.max(0, di.quantity * p.unitPrice - (p.discount || 0));
      return { itemId: di.itemId, description: di.description || '', quantity: di.quantity, unitPrice: p.unitPrice, discount: p.discount || 0, total };
    });

    const subtotal = invoiceItems.reduce((s: number, i: any) => s + i.total, 0);

    // Next invoice number
    const lastInv = await prisma.salesInvoice.findFirst({ orderBy: { id: 'desc' } });
    const invNum  = lastInv ? parseInt(lastInv.invoiceNumber.replace('INV-', '')) + 1 : 1;
    const invoiceNumber = `INV-${String(invNum).padStart(5, '0')}`;

    const today   = new Date();
    const dueDate = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

    const invoice = await prisma.salesInvoice.create({
      data: {
        invoiceNumber,
        date:       today,
        dueDate,
        customerId: note.customerId,
        orderId:    note.orderId,
        status:     'SENT',
        subtotal,
        tax:        0,
        discount:   0,
        total:      subtotal,
        amountPaid: 0,
        items:      { create: invoiceItems },
      },
    });

    // Mark delivery as Delivered
    await prisma.deliveryNote.update({ where: { id }, data: { status: 'Delivered' } });

    res.status(201).json(invoice);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// GET /delivery-notes/orders/:customerId
// Returns customer's open sales orders with their items
export const customerOrders = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const customerId = Number(req.params.customerId);
    const orders = await prisma.salesOrder.findMany({
      where: {
        customerId,
        status: { notIn: ['CANCELLED'] },
      },
      include: {
        items: {
          include: { item: { select: { id: true, name: true, unit: true, code: true } } },
        },
      },
      orderBy: { date: 'desc' },
    });
    res.json(orders);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

// GET /delivery-notes/pending/:customerId
// Returns items from Sales Invoices not yet fully delivered for a customer
export const pendingItems = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const customerId = Number(req.params.customerId);

    const invoiceItems = await prisma.salesInvoiceItem.findMany({
      where: {
        invoice: { customerId, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        itemId: { not: null },
      },
      include: { item: { select: { id: true, name: true, unit: true, code: true } } },
    });

    const deliveredItems = await prisma.deliveryNoteItem.findMany({
      where: { deliveryNote: { customerId, status: { not: 'Cancelled' } } },
      select: { itemId: true, quantity: true },
    });

    const deliveredMap: Record<number, number> = {};
    for (const d of deliveredItems) {
      deliveredMap[d.itemId] = (deliveredMap[d.itemId] || 0) + d.quantity;
    }

    const invoicedMap: Record<number, { itemId: number; itemName: string; unit: string; code: string; invoicedQty: number }> = {};
    for (const ii of invoiceItems) {
      if (!ii.itemId || !ii.item) continue;
      if (!invoicedMap[ii.itemId]) {
        invoicedMap[ii.itemId] = { itemId: ii.itemId, itemName: ii.item.name, unit: ii.item.unit, code: ii.item.code, invoicedQty: 0 };
      }
      invoicedMap[ii.itemId].invoicedQty += ii.quantity;
    }

    const pending = Object.values(invoicedMap)
      .map(inv => ({
        itemId: inv.itemId, itemName: inv.itemName, unit: inv.unit, code: inv.code,
        invoicedQty: inv.invoicedQty,
        deliveredQty: deliveredMap[inv.itemId] || 0,
        pendingQty: inv.invoicedQty - (deliveredMap[inv.itemId] || 0),
      }))
      .filter(p => p.pendingQty > 0)
      .sort((a, b) => a.itemName.localeCompare(b.itemName));

    res.json(pending);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
