import express from "express";
import { createEnrollment, checkPaymentStatus, getExistingEnrollment, getInstallments, verifyLogin, listPaidEnrollments, enrollmentSummary, createEnrollmentByAdmin, updateStudentModality, mercadoPagoWebhook, listSeasons } from "../controllers/enrollmentController.js";
import { requireAuth } from '../middleware/authMiddleware.js';

import prisma from "../db.js";

const router = express.Router();

//CADASTRO
router.post("/register", createEnrollment);
router.post("/admin/create", requireAuth, createEnrollmentByAdmin);
router.put("/admin/modality", requireAuth, updateStudentModality);

router.get("/existing", getExistingEnrollment);
router.get("/installments", getInstallments);
router.get("/paid", listPaidEnrollments);
router.get("/seasons", listSeasons);
router.get("/summary", enrollmentSummary);
router.get("/status/:id", checkPaymentStatus);
router.post("/webhook/mercadopago", mercadoPagoWebhook);


//LOGIN
router.post("/login", verifyLogin);

export default router; 