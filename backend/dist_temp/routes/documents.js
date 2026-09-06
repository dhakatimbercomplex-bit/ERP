"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const documentController_1 = require("../controllers/documentController");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// Folders
router.get('/folders', documentController_1.getFolders);
router.post('/folders', documentController_1.createFolder);
router.put('/folders/:id', documentController_1.renameFolder);
router.delete('/folders/:id', documentController_1.deleteFolder);
// Documents
router.get('/', documentController_1.getDocuments);
router.post('/', documentController_1.upload.single('file'), documentController_1.uploadDocument);
router.post('/create-excel', documentController_1.createExcel);
router.get('/:id/download', documentController_1.downloadDocument);
router.put('/:id/move', documentController_1.moveDocument);
router.delete('/:id', documentController_1.deleteDocument);
exports.default = router;
