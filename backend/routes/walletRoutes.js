const express = require("express");
const router = express.Router();
const { requireRole } = require("../middleware/auth");
const WalletController = require("../controllers/WalletController");

// All wallet routes are for authenticated users with role "user"
router.use(requireRole(["user"]));

router.get("/", WalletController.getWallet);
router.post("/payment-methods", WalletController.createPaymentMethod);
router.delete("/payment-methods/:id", WalletController.deletePaymentMethod);
router.patch("/auto-renew", WalletController.updateAutoRenew);

module.exports = router;

