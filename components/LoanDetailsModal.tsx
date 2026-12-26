import React, { useState, useEffect, useMemo } from "react";
import { Loan, Client, LoanStatus } from "../types";
import {
  X,
  Banknote,
  Calendar,
  Percent,
  Clock,
  AlertTriangle,
  Edit,
  Trash2,
  Save,
  Loader2,
  TrendingDown,
  Infinity as InfinityIcon,
  User,
  MapPin,
  Phone,
  Mail,
  FileText,
  Check,
  Copy,
  Lock,
  RotateCcw,
  FileDown,
  CreditCard,
  Share2,
  Send,
  MessageCircle,
  ChevronLeft,
} from "lucide-react";
import {
  formatCurrency,
  calculateLoanProgress,
  formatPhone,
} from "../services/utils";
import PaymentHistory from "./PaymentHistory";
import { useDataContext } from "../contexts/DataContext";
import { useAppContext } from "../contexts/AppContext";
import { InputField, MoneyInput } from "./FormFields";
import { calculateMonthlyInterest, isPersonalFundLoan } from "../config";
import { generateLoanHistoryPDF } from "../services/pdfService";

interface LoanDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: Loan | null;
  client: Client | null;
  initialTab?: "details" | "payment" | "history" | "edit";
}

// Subcomponente para datos estáticos
const InfoRow = ({
  icon: Icon,
  label,
  value,
  onCopy,
}: {
  icon: any;
  label: string;
  value: string | undefined;
  onCopy?: boolean;
}) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    if (value) {
      navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="flex items-start gap-3 py-2 border-b border-slate-700/50 last:border-0">
      <div className="mt-0.5 text-slate-500">
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-0.5">
          {label}
        </p>
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-slate-200 truncate">
            {value || "No especificado"}
          </p>
          {onCopy && value && (
            <button
              onClick={handleCopy}
              className="text-slate-600 hover:text-primary-400 transition-colors"
            >
              {copied ? (
                <Check size={12} className="text-green-500" />
              ) : (
                <Copy size={12} />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const LoanDetailsModal: React.FC<LoanDetailsModalProps> = ({
  isOpen,
  onClose,
  loan: propLoan,
  client: propClient,
  initialTab = "details",
}) => {
  const {
    allLoans,
    loans,
    archivedLoans,
    clients,
    handleUpdateLoan,
    handleUpdateClient,
    handleDeleteLoan,
    handleRegisterPayment,
    handleBalanceCorrection,
    handleConvertPersonalLoanPaymentsToZeroInterest,
    handleToggleOverdueStatus,
    suggestedOverdues,
    handleConfirmOverdue,
    handleManualAddOverdue,
    handleDeleteOverdueMonth,
    handleClearOverdueHistory,
    handleCleanDeleteClient,
  } = useDataContext();
  const { showConfirmModal, showToast } = useAppContext();

  // Always use the latest reactive loan from allLoans so updates show instantly without leaving/reopening
  const loan = useMemo(() => {
    if (!propLoan?.id) return propLoan;
    return allLoans.find((l) => l.id === propLoan.id) || loans.find((l) => l.id === propLoan.id) || archivedLoans.find((l) => l.id === propLoan.id) || propLoan;
  }, [allLoans, loans, archivedLoans, propLoan]);

  const client = useMemo(() => {
    if (!loan?.clientId) return propClient;
    return clients.find((c) => c.id === loan.clientId) || propClient;
  }, [clients, loan?.clientId, propClient]);

  const isPersonalFund = isPersonalFundLoan(loan);

  const [activeTab, setActiveTab] = useState<
    "details" | "payment" | "history" | "edit" | "security"
  >(initialTab as any);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab as any);
    }
  }, [initialTab, isOpen]);

  const currentSuggestions = useMemo(() => {
    if (!loan) return [];
    return suggestedOverdues.filter((s) => s.loanId === loan.id);
  }, [suggestedOverdues, loan?.id]);

  const totalOverdueInterest = useMemo(() => {
    if (!loan?.overdueHistory) return 0;
    return loan.overdueHistory
      .filter((h) => h.status === "pendiente")
      .reduce((acc, curr) => acc + curr.amount, 0);
  }, [loan?.overdueHistory]);

  const currentMonthInterest = useMemo(() => {
    if (!loan?.remainingCapital || isPersonalFund) return 0;
    return calculateMonthlyInterest(loan.remainingCapital, loan.interestRate).interest;
  }, [loan?.remainingCapital, loan?.interestRate, isPersonalFund]);

  const totalLiquidationAmount = useMemo(() => {
    if (!loan || loan.remainingCapital <= 0) return 0;
    return (
      loan.remainingCapital +
      currentMonthInterest +
      (loan.pendingInterest || 0) +
      totalOverdueInterest
    );
  }, [loan, currentMonthInterest, totalOverdueInterest]);

  // States for Edit Forms
  const [loanFormData, setLoanFormData] = useState<Partial<Loan>>({});
  const [clientFormData, setClientFormData] = useState<Partial<Client>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCleanDeleteConfirm, setShowCleanDeleteConfirm] = useState(false);
  const [cleanDeletePassword, setCleanDeletePassword] = useState("");

  // Overdue Manual Entry State
  const [showManualOverdue, setShowManualOverdue] = useState(false);
  const [manualOverdueMonth, setManualOverdueMonth] = useState("");
  const [manualOverdueYear, setManualOverdueYear] = useState(
    new Date().getFullYear(),
  );
  const [manualOverdueAmount, setManualOverdueAmount] = useState("");

  // Message Type State
  const [msgType, setMsgType] = useState<"recommended" | "direct" | "premium" | "reminder_normal">(
    "reminder_normal",
  );
  const [reminderCapitalDiscount, setReminderCapitalDiscount] = useState("");

  // Balance Correction State
  const [showCorrectionInput, setShowCorrectionInput] = useState(false);
  const [correctionBalance, setCorrectionBalance] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");

  // Capital Condonation State
  const [showCondonationPanel, setShowCondonationPanel] = useState(false);
  const [condonationPercent, setCondonationPercent] = useState<number | "custom">(100);
  const [customCondonationPercent, setCustomCondonationPercent] = useState("");
  const [condonationNotes, setCondonationNotes] = useState("");

  // Payment Form State
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Efectivo" | "Banco">(
    "Efectivo",
  );
  const [showInterestCovered, setShowInterestCovered] = useState(false);

  // Manual Interest State (for Fondo Personal loans)
  const [manualInterestAmount, setManualInterestAmount] = useState("");
  const [showManualInterestForm, setShowManualInterestForm] = useState(false);
  const [standaloneInterestAmount, setStandaloneInterestAmount] = useState("");
  const [standaloneInterestDate, setStandaloneInterestDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [standaloneInterestMethod, setStandaloneInterestMethod] = useState<
    "Efectivo" | "Banco"
  >("Efectivo");
  const [standaloneInterestNotes, setStandaloneInterestNotes] = useState("");
  const [showConvertZeroInterestPanel, setShowConvertZeroInterestPanel] = useState(false);
  const [revertTreasuryOnConvert, setRevertTreasuryOnConvert] = useState(true);

  const personalLoanInterestSummary = useMemo(() => {
    if (!loan || !isPersonalFund) {
      return { totalInterest: 0, bankInterest: 0, cashInterest: 0, hasInterest: false };
    }
    let totalInterest = 0;
    let bankInterest = 0;
    let cashInterest = 0;
    (loan.paymentHistory || []).forEach((p) => {
      const interestVal = Number(p.interestPaid) || 0;
      const payoffVal = Number(p.payOffRegular ?? interestVal) || 0;
      if (interestVal > 0) {
        totalInterest += interestVal;
      }
      if (payoffVal > 0) {
        if (p.paymentMethod === "Banco") bankInterest += payoffVal;
        else cashInterest += payoffVal;
      }
    });
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const hasAutoInterestSource =
      (Number(loan.interestRate) || 0) > 0 ||
      (loan.paymentHistory || []).some(
        (p) => (Number(p.interestPaid) || 0) > 0 && (Number(p.capitalPaid) || 0) > 0
      );
    return {
      totalInterest: round2(totalInterest),
      bankInterest: round2(bankInterest),
      cashInterest: round2(cashInterest),
      hasInterest: totalInterest > 0.005 && hasAutoInterestSource,
    };
  }, [loan, isPersonalFund]);

  useEffect(() => {
    if (loan && client) {
      setLoanFormData({
        initialCapital: loan.initialCapital || loan.amount,
        amount: loan.amount,
        remainingCapital: loan.remainingCapital,
        pendingInterest: loan.pendingInterest || 0,
        pendingInterestDetails: loan.pendingInterestDetails || "",
        term: loan.term,
        interestRate: loan.interestRate,
        startDate: new Date(loan.startDate).toISOString().split("T")[0],
        status: loan.status,
        notes: loan.notes || "",
      });
      setClientFormData({
        name: client.name,
        idNumber: client.idNumber,
        phone: client.phone,
        address: client.address,
        email: client.email,
      });

      setActiveTab(initialTab);
      setPaymentAmount("");
      setPaymentNotes("");
      setManualInterestAmount("");
      setShowManualInterestForm(false);
      setStandaloneInterestAmount("");
      setStandaloneInterestNotes("");
      setShowConvertZeroInterestPanel(false);
      setRevertTreasuryOnConvert(true);
      setPaymentMethod("Efectivo");
      setShowCorrectionInput(false);
    }
  }, [loan, client, isOpen, initialTab]);

  const paymentPreview = useMemo(() => {
    if (!loan || !paymentAmount) return null;
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) return null;

    if (isPersonalFund) {
      const manualInt = Math.max(0, parseFloat(manualInterestAmount) || 0);
      const payOffRegular = Math.min(amount, manualInt);
      const capitalPart = Math.max(0, amount - payOffRegular);
      const newBalance = Math.max(0, loan.remainingCapital - capitalPart);

      return {
        interestPart: payOffRegular,
        regularInterestPaid: payOffRegular,
        capitalPart,
        newBalance,
        pendingInterestPaid: 0,
      };
    }

    const monthlyInterest = calculateMonthlyInterest(
      loan.remainingCapital,
      loan.interestRate,
    ).interest;
    const pendingInt = loan.pendingInterest || 0;

    const payOffPending = Math.min(amount, pendingInt);
    const amountAfterPending = amount - payOffPending;

    const payOffRegular = Math.min(amountAfterPending, monthlyInterest);
    const amountAfterRegular = amountAfterPending - payOffRegular;

    const totalInterestPaid = payOffPending + payOffRegular;

    const capitalPart = Math.max(0, amountAfterRegular);
    const newBalance = Math.max(0, loan.remainingCapital - capitalPart);

    return {
      interestPart: totalInterestPaid,
      regularInterestPaid: payOffRegular,
      capitalPart,
      newBalance,
      pendingInterestPaid: payOffPending,
    };
  }, [loan, paymentAmount, isPersonalFund, manualInterestAmount]);

  const interestDueDisplay = useMemo(() => {
    if (!loan || isPersonalFund) return 0;
    return calculateMonthlyInterest(loan.remainingCapital, loan.interestRate)
      .interest;
  }, [loan, isPersonalFund]);

  const pendingInterestDisplay = loan?.pendingInterest || 0;

  useEffect(() => {
    if (isOpen) {
      window.history.pushState({ modalOpen: true }, "");

      const handlePopState = () => {
        onClose();
      };

      window.addEventListener("popstate", handlePopState);
      document.body.style.overflow = "hidden";

      return () => {
        window.removeEventListener("popstate", handlePopState);
        document.body.style.overflow = "auto";
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen || !loan || !client) return null;

  const isIndefinite = loan.term === 0;
  const hasHistory = loan.paymentsMade > 0;

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      // Update Loan
      const updatedLoan = { ...loanFormData };
      // Ensure consistency: if amount changed, sync initialCapital
      if (updatedLoan.amount) {
        updatedLoan.initialCapital = updatedLoan.amount;
      } else if (updatedLoan.initialCapital) {
        updatedLoan.amount = updatedLoan.initialCapital;
      }

      // Removing dangerous manual edits for remainingCapital from this specific submit to avoid history desync
      // (Remaining capital is now handled via handleCorrectionSubmit)
      delete updatedLoan.remainingCapital;

      await Promise.all([
        handleUpdateLoan(loan.id, updatedLoan),
        handleUpdateClient(client.id, clientFormData),
      ]);

      setActiveTab("details");
      showToast("Datos actualizados correctamente", "success");
    } catch (error) {
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCorrectionSubmit = async () => {
    const newBalance = parseFloat(correctionBalance);
    if (isNaN(newBalance) || newBalance < 0) {
      showToast("Introduce un saldo válido.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await handleBalanceCorrection(
        loan.id,
        newBalance,
        correctionReason || "Ajuste manual",
      );
      setShowCorrectionInput(false);
      setCorrectionBalance("");
      setCorrectionReason("");
      setLoanFormData((prev) => ({ ...prev, remainingCapital: newBalance })); // UI Update
    } catch (error) {
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCondonationSubmit = async () => {
    const currentCapital = loan.remainingCapital;
    if (currentCapital <= 0) {
      showToast("El préstamo ya no tiene capital pendiente para condonar.", "error");
      return;
    }

    let percent = 0;
    if (condonationPercent === "custom") {
      percent = parseFloat(customCondonationPercent);
    } else {
      percent = condonationPercent;
    }

    if (isNaN(percent) || percent <= 0 || percent > 100) {
      showToast("Por favor, introduce un porcentaje válido entre 1% y 100%.", "error");
      return;
    }

    const valueToForgive = (currentCapital * percent) / 100;
    const newBalance = Math.max(0, currentCapital - valueToForgive);

    setIsSubmitting(true);
    try {
      const reason = `CONDONACIÓN DE CAPITAL (${percent}%): ${condonationNotes || "Amortización voluntaria por gracia"}`;
      
      await handleBalanceCorrection(
        loan.id,
        newBalance,
        reason,
      );

      setShowCondonationPanel(false);
      setCondonationNotes("");
      setCustomCondonationPercent("");
      setLoanFormData((prev) => ({ ...prev, remainingCapital: newBalance })); // UI Update
      showToast(
        `Condonación de €${valueToForgive.toFixed(2)} (${percent}%) completada con éxito.`,
        "success"
      );
    } catch (error) {
      console.error(error);
      showToast("Error al realizar la condonación.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentAmount || !loan) return;
    setIsSubmitting(true);
    try {
      const parsedAmount = parseFloat(paymentAmount);
      const effectiveManualInterest = isPersonalFund
        ? Math.max(0, parseFloat(manualInterestAmount) || 0)
        : undefined;
      const isLiquidation = isPersonalFund
        ? parsedAmount >= loan.remainingCapital + (effectiveManualInterest || 0) - 0.01
        : parsedAmount >= totalLiquidationAmount - 0.01;
      await handleRegisterPayment(
        loan.id,
        parsedAmount,
        paymentDate,
        paymentNotes,
        paymentMethod,
        isLiquidation,
        effectiveManualInterest
      );
      setPaymentAmount("");
      setManualInterestAmount("");
      setPaymentNotes("");
      setPaymentMethod("Efectivo");
      
      if (isLiquidation) {
        showToast("¡Préstamo liquidado por completo! Guardado en préstamos finalizados con historial preservado.", "success");
      } else {
        showToast("Pago registrado exitosamente. Historial actualizado al momento.", "success");
      }

      // Switch to history tab so user sees the newly created payment record and its single PDF receipt options immediately
      setActiveTab("history");

      // MEJORA: Auto-detección de recuperación de mora
      if (loan.status === LoanStatus.OVERDUE && !isLiquidation) {
        setTimeout(() => {
          showConfirmModal({
            title: "¿Normalizar Estado?",
            message:
              'Este préstamo estaba en mora. ¿Deseas cambiar su estado a "Pendiente/Al día" después de este pago para reducir el índice de morosidad global?',
            onConfirm: async () => {
              await handleUpdateLoan(loan.id, { status: LoanStatus.PENDING });
              showToast(
                "Estado normalizado. La morosidad ha bajado.",
                "success",
              );
            },
            type: "info",
            // @ts-ignore
            confirmText: "Sí, normalizar",
            // @ts-ignore
            cancelText: "Mantener mora",
          });
        }, 500);
      }
    } catch (e: any) {
      console.error("Error al registrar pago:", e);
      showToast(e.message || "Error al procesar el pago", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStandaloneInterestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(standaloneInterestAmount);
    if (!loan || isNaN(amt) || amt <= 0) {
      showToast("Introduce un monto de interés válido.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await handleRegisterPayment(
        loan.id,
        amt,
        standaloneInterestDate,
        standaloneInterestNotes.trim() || "Interés manual registrado",
        standaloneInterestMethod,
        false,
        amt
      );
      setStandaloneInterestAmount("");
      setStandaloneInterestNotes("");
      setShowManualInterestForm(false);
      showToast(
        "Interés manual registrado correctamente (el capital pendiente no cambió).",
        "success"
      );
    } catch (err: any) {
      console.error("Error al registrar interés manual:", err);
      showToast(err.message || "Error al registrar interés manual", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmConvertToZeroInterest = async () => {
    if (!loan || !isPersonalFund) return;
    setIsSubmitting(true);
    try {
      await handleConvertPersonalLoanPaymentsToZeroInterest(
        loan.id,
        revertTreasuryOnConvert
      );
      setShowConvertZeroInterestPanel(false);
    } catch (err: any) {
      console.error("Error al convertir pagos a 0% interés:", err);
      showToast(err.message || "Error al convertir pagos", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const onDelete = () => {
    showConfirmModal({
      title: "Borrar Registro del Préstamo",
      message: `¡ATENCIÓN! ¿Eliminar permanentemente el registro del préstamo de ${formatCurrency(loan.amount)}? Esto borrará TODO su historial. (Para liquidar un préstamo, usa el botón "Liquidar Préstamo" en su lugar).`,
      onConfirm: async () => {
        await handleDeleteLoan(loan.id, client.name);
        onClose();
      },
      type: "warning",
    });
  };

  const onCleanDelete = async () => {
    if (cleanDeletePassword !== "bn8237") {
      showToast("Contraseña incorrecta", "error");
      return;
    }

    showConfirmModal({
      title: 'Borrado "Clean" (Pruebas)',
      message: `ATENCIÓN: Este borrado eliminará a ${client.name} y TODOS sus préstamos. Además, REVERTIRÁ los movimientos contables (reintegrará los capitales prestados y restará los cobros realizados). Usa esto SOLAMENTE si el registro fue una prueba.`,
      onConfirm: async () => {
        await handleCleanDeleteClient(client.id);
        onClose();
        showToast(
          "Cliente y préstamos eliminados (Movimientos revertidos)",
          "success",
        );
      },
      type: "danger",
    });
  };

  const setQuickAmount = (type: "interest" | "full") => {
    if (type === "interest") {
      const pendingInt = pendingInterestDisplay + totalOverdueInterest;
      const targetAmount = pendingInt > 0 ? pendingInt : currentMonthInterest;
      setPaymentAmount(targetAmount.toFixed(2));
    }
    if (type === "full") {
      const manualExtra = isPersonalFund
        ? Math.max(0, parseFloat(manualInterestAmount) || 0)
        : 0;
      setPaymentAmount((totalLiquidationAmount + manualExtra).toFixed(2));
    }
  };

  const getShareMessage = (
    type: "recommended" | "direct" | "premium" | "reminder_normal" = "recommended",
  ) => {
    if (!client || !loan) return "";

    const overdueItems = (loan.overdueHistory || []).filter(
      (h) => h.status === "pendiente",
    );
    const totalOverdue = overdueItems.reduce(
      (acc, curr) => acc + curr.amount,
      0,
    );

    const firstName = client.name.split(" ")[0];

    if (type === "reminder_normal") {
      const { interest } = isPersonalFund
        ? { interest: 0 }
        : calculateMonthlyInterest(loan.remainingCapital, loan.interestRate);
      const currentMonthName = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(new Date());
      const capitalizedMonth = currentMonthName.charAt(0).toUpperCase() + currentMonthName.slice(1);
      const baseTotal = interest + (loan.pendingInterest || 0);
      
      let msg = `¡Hola *${firstName}*! 👋 ¿Cómo estás? Espero que todo se encuentre excelente.\n\n`;
      msg += `Te comparto el detalle de pago correspondiente al mes de *${capitalizedMonth}*:\n\n`;
      msg += `📊 *Resumen del Préstamo:*\n`;
      msg += `• *Capital Pendiente:* ${formatCurrency(loan.remainingCapital)}\n`;
      if (isPersonalFund) {
        if (loan.pendingInterest && loan.pendingInterest > 0) {
          msg += `• *Intereses Acumulados:* ${formatCurrency(loan.pendingInterest)}\n`;
        }
        msg += `• *Total para Liquidar Préstamo:* ${formatCurrency(totalLiquidationAmount)}\n\n`;
      } else {
        if (loan.pendingInterest && loan.pendingInterest > 0) {
          msg += `• *Intereses Acumulados:* ${formatCurrency(baseTotal)} _(Mes actual: ${formatCurrency(interest)} + Anterior pendiente: ${formatCurrency(loan.pendingInterest)})_\n`;
        } else {
          msg += `• *Interés a Abonar (8%):* ${formatCurrency(interest)}\n`;
        }
        msg += `• *Total para Liquidar Préstamo:* ${formatCurrency(totalLiquidationAmount)} _(Capital + Interés del período)_\n\n`;
      }
      msg += isPersonalFund
        ? `⚠️ *Importante:* Todo abono que realices reduce directamente tu capital pendiente.\n\n`
        : `⚠️ *Importante:* Recuerda mantener al día tus intereses y, en lo posible, abonar al capital. Todo pago adicional reduce directamente tu deuda y baja tus futuros intereses.\n\n`;
      msg += `Agradezco tu puntualidad de siempre.`;
      return msg;
    }

    if (overdueItems.length === 0) {
      return `¡Hola *${firstName}*! 👋\n\nPaso por aquí para saludarte y comentarte que tu cuenta está totalmente al día. ¡Muchas gracias por tu excelente puntualidad! Seguimos adelante. 🚀`;
    }

    if (type === "direct") {
      let msg = `Hola *${firstName}*, ¿cómo estás? Te envío el detalle de los intereses pendientes a la fecha:\n\n`;
      overdueItems.forEach((item) => {
        msg += `📍 *${item.monthName} ${item.year}:* ${formatCurrency(item.amount)}\n`;
      });
      msg += `\n💵 *Total:* ${formatCurrency(totalOverdue)}\n\nQuedamos atentos a tu confirmación. ¡Saludos!`;
      return msg;
    }

    if (type === "premium") {
      let msg = `Estimado(a) *${firstName}*, es un gusto saludarte. Espero que estés teniendo una excelente semana.\n\n`;
      msg += `Como parte de nuestro seguimiento de cortesía, te compartimos el estado actual de los compromisos de tu cuenta:\n\n`;
      overdueItems.forEach((item) => {
        msg += `📍 *${item.monthName} ${item.year}:* ${formatCurrency(item.amount)}\n`;
      });
      msg += `\n🏛️ *Saldo pendiente:* ${formatCurrency(totalOverdue)}\n\n`;
      msg += `Nuestro compromiso es brindarte la mejor experiencia y asegurar la salud de tu cuenta con nosotros. Si necesitas asistencia, estamos a tu disposición.\n\nUn cordial saludo.`;
      return msg;
    }

    // Recommended
    let message = `¡Hola *${firstName}*! 👋 ¿Cómo estás? Espero que todo vaya excelente.\n\n`;
    message += `Te paso por aquí este recordatorio de los intereses que tenemos pendientes por regularizar:\n\n`;

    overdueItems.forEach((item) => {
      message += `📍 *${item.monthName} ${item.year}:* ${formatCurrency(item.amount)}\n`;
    });

    message += `\n💰 *Total pendiente:* ${formatCurrency(totalOverdue)}\n\n`;
    message += `Valoramos mucho tu confianza y queremos que tu cuenta siga marchando en orden para que sigamos creciendo juntos. Por favor, cuando tengas un momento nos avisas para coordinar.\n\n`;
    message += `¡Cualquier duda quedo a tu orden! Un gran abrazo.`;

    return message;
  };

  const handleCopyReport = () => {
    const message = getShareMessage(msgType);
    if (!message) return;
    navigator.clipboard.writeText(message);
    showToast("Reporte copiado al portapapeles", "success");
  };

  const handleShareReportWhatsApp = () => {
    const message = getShareMessage(msgType);
    if (!message) return;
    const phone = client?.phone ? client.phone.replace(/[^0-9]/g, '') : '';
    const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleClose = () => {
    // If the modal was opened normally, it pushed a state.
    // If we close manually, we should pop it to keep history clean
    if (window.history.state?.modalOpen) {
      window.history.back();
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/95 backdrop-blur-xl flex justify-center items-center z-50 animate-modal-backdrop sm:p-4"
      onClick={handleClose}
    >
      {/* Modal Card - Fixed Max Height on Desktop, Full on Mobile */}
      <div
        className="bg-slate-900 w-full h-full sm:h-auto sm:max-h-[95vh] sm:max-w-6xl rounded-none sm:rounded-3xl shadow-2xl flex flex-col border border-slate-700/50 overflow-hidden animate-modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header Global - SAFE AREA OPTIMIZED FOR IOS/ANDROID */}
        <div className="px-4 pb-4 sm:pt-4 pt-12 bg-slate-800/80 border-b border-slate-700 flex justify-between items-center shrink-0 z-10 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={handleClose}
              className="sm:hidden -ml-1 p-2 rounded-full text-primary-400 active:scale-90 transition-transform"
              aria-label="Volver"
            >
              <ChevronLeft size={26} strokeWidth={2.5} />
            </button>
            <div className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 bg-gradient-to-br from-primary-600 to-indigo-700 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-primary-900/50">
              {client.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-xl font-heading font-bold text-white leading-tight truncate">
                {client.name}
              </h2>
              <div className="flex items-center gap-2 text-[10px] sm:text-sm text-slate-400">
                <span className="font-mono bg-slate-700/50 px-1.2 rounded truncate max-w-[80px] sm:max-w-none">
                  {client.idNumber || "Sin ID"}
                </span>
                <span className="w-1 h-1 bg-slate-600 rounded-full shrink-0"></span>
                <span
                  className={`font-bold shrink-0 ${loan.status === LoanStatus.OVERDUE ? "text-red-400" : "text-emerald-400"}`}
                >
                  {loan.status}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 sm:p-2.5 rounded-full hover:bg-slate-700 text-slate-400 transition-colors shrink-0 bg-slate-800/50 border border-slate-700 sm:border-transparent ml-2"
          >
            <X size={20} className="sm:hidden" />
            <X size={24} className="hidden sm:block" />
          </button>
        </div>

        {/* Body Wrapper */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
          {/* 2. Sidebar: Detalles del Cliente (Estilo Expediente) */}
          <div className="lg:w-80 bg-slate-800/30 border-r border-slate-700 overflow-y-auto p-6 hidden lg:block shrink-0">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <User size={14} /> Ficha del Cliente
            </h3>

            <div className="space-y-1 mb-6">
              <InfoRow icon={MapPin} label="Dirección" value={client.address} />
              <InfoRow
                icon={Phone}
                label="Teléfono"
                value={formatPhone(client.phone || "")}
                onCopy
              />
              <InfoRow icon={Mail} label="Email" value={client.email} onCopy />
              <InfoRow
                icon={Calendar}
                label="Cliente Desde"
                value={new Date(client.joinDate).toLocaleDateString()}
              />
            </div>

            <div className="bg-primary-900/20 rounded-xl p-4 border border-primary-500/20">
              <p className="text-[10px] text-primary-300 font-bold uppercase mb-1">
                Préstamo Actual
              </p>
              <p className="text-2xl font-bold text-white mb-2">
                {formatCurrency(loan.remainingCapital)}
              </p>
              <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary-500"
                  style={{ width: `${calculateLoanProgress(loan)}%` }}
                ></div>
              </div>
              <p className="text-xs text-right text-primary-400 mt-1">
                {calculateLoanProgress(loan).toFixed(0)}% Pagado
              </p>
            </div>
          </div>

          {/* 3. Main Content: Tabs y Vistas */}
          <div className="flex-1 flex flex-col bg-slate-900/50 min-w-0 min-h-0">
            {/* Tabs Navigation */}
            <div className="flex border-b border-slate-700 bg-slate-800/50 text-sm shrink-0 overflow-x-auto no-scrollbar">
              <button
                onClick={() => setActiveTab("details")}
                className={`flex-1 min-w-[90px] py-3 border-b-2 font-medium transition-colors ${activeTab === "details" ? "border-primary-500 text-primary-400 bg-primary-500/5" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/5"}`}
              >
                Gestión
              </button>
              <button
                onClick={() => setActiveTab("payment")}
                className={`flex-1 min-w-[90px] py-3 border-b-2 font-medium transition-colors ${activeTab === "payment" ? "border-primary-500 text-primary-400 bg-primary-500/5" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/5"}`}
              >
                Cobrar
              </button>
              <button
                onClick={() => setActiveTab("history")}
                className={`flex-1 min-w-[90px] py-3 border-b-2 font-medium transition-colors ${activeTab === "history" ? "border-primary-500 text-primary-400 bg-primary-500/5" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/5"}`}
              >
                Historial
              </button>
              <button
                onClick={() => setActiveTab("edit")}
                className={`flex-1 min-w-[90px] py-3 border-b-2 font-medium transition-colors ${activeTab === "edit" ? "border-primary-500 text-primary-400 bg-primary-500/5" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/5"}`}
              >
                Editar
              </button>
              <button
                onClick={() => setActiveTab("security")}
                className={`flex-1 min-w-[90px] py-3 border-b-2 font-medium transition-colors ${activeTab === "security" ? "border-primary-500 text-red-400 bg-red-500/5" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/5"}`}
              >
                Seguridad
              </button>
            </div>

            {/* Scrollable Container with Fixes */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 scroll-smooth pb-32 touch-pan-y min-h-0">
              {/* TAB: GESTIÓN (Dashboard) */}
              {activeTab === "details" && (
                <div className="space-y-6 animate-fade-in">
                  {/* Mobile Client Info */}
                  <div className="lg:hidden bg-slate-800 p-4 rounded-xl border border-slate-700 mb-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-3 text-sm text-slate-300">
                        <Phone size={16} className="text-slate-500" />{" "}
                        <a
                          href={`tel:${client.phone}`}
                          className="hover:text-primary-400 transition-colors"
                        >
                          {formatPhone(client.phone || "")}
                        </a>
                      </div>
                      {client.address && (
                        <div className="flex items-center gap-3 text-sm text-slate-300">
                          <MapPin size={16} className="text-slate-500" />{" "}
                          <span className="truncate">{client.address}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                    <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
                      <p className="text-xs text-slate-400 uppercase">
                        Capital Inicial
                      </p>
                      <p className="text-lg font-bold text-white mt-1">
                        {formatCurrency(loan.initialCapital)}
                      </p>
                      {(loan.source || loan.fundingSource) && (
                        <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">
                          Origen: {loan.source || loan.fundingSource}
                          {isPersonalFund && (
                            <span className="block text-amber-400/90 normal-case font-semibold mt-0.5">
                              Sin interés automático
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 relative overflow-hidden">
                      <div className="absolute right-0 top-0 p-2 opacity-10">
                        <Banknote size={40} />
                      </div>
                      <p className="text-xs text-primary-400 font-bold uppercase">
                        Capital Pendiente
                      </p>
                      <p className="text-2xl font-bold text-white mt-1">
                        {formatCurrency(loan.remainingCapital)}
                      </p>
                    </div>
                    <div
                      className={`bg-slate-800 p-4 rounded-xl border border-slate-700`}
                    >
                      <p className="text-xs text-slate-400 font-bold uppercase">
                        Meses en Mora
                      </p>
                      <p className={`text-lg font-bold mt-1 text-slate-200`}>
                        {
                          (loan.overdueHistory || []).filter(
                            (h) => h.status === "pendiente",
                          ).length
                        }
                      </p>
                      <p className="text-[10px] text-slate-500 leading-tight mt-1">
                        Registros pendientes de cobro informativo
                      </p>
                    </div>
                    <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
                      <p className="text-xs text-slate-400 uppercase">
                        Interés Generado
                      </p>
                      <p className="text-lg font-bold text-green-400 mt-1">
                        {formatCurrency(loan.totalInterestPaid)}
                      </p>
                      {isPersonalFund && (
                        <button
                          type="button"
                          onClick={() => setShowManualInterestForm((prev) => !prev)}
                          className="mt-2 w-full text-[10px] font-bold uppercase px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                        >
                          {showManualInterestForm ? "Cerrar" : "+ Añadir Interés"}
                        </button>
                      )}
                    </div>
                    <div className="bg-slate-800 p-4 rounded-xl border border-slate-700">
                      <p className="text-xs text-slate-400 uppercase">Plazo</p>
                      <p className="text-lg font-bold text-white mt-1 flex items-center gap-2">
                        {isIndefinite ? <InfinityIcon size={20} /> : loan.term}
                        <span className="text-xs font-normal text-slate-500">
                          {isIndefinite ? "Indefinido" : "Meses"}
                        </span>
                      </p>
                    </div>
                  </div>

                  {isPersonalFund && showManualInterestForm && (
                    <form
                      onSubmit={handleStandaloneInterestSubmit}
                      className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-4 space-y-4 animate-fade-in"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                            <Percent size={16} /> Registrar Interés Manual (Fondo Personal)
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Se suma únicamente a intereses generados y tesorería; el capital pendiente ({formatCurrency(loan.remainingCapital)}) no cambia.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowManualInterestForm(false)}
                          className="text-slate-400 hover:text-white p-1"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <InputField
                          label="Monto de Interés (€)"
                          name="standaloneInterestAmount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="Ej: 50.00"
                          value={standaloneInterestAmount}
                          onChange={(e) => setStandaloneInterestAmount(e.target.value)}
                          required
                        />
                        <InputField
                          label="Fecha"
                          name="standaloneInterestDate"
                          type="date"
                          value={standaloneInterestDate}
                          onChange={(e) => setStandaloneInterestDate(e.target.value)}
                          required
                        />
                        <div>
                          <label className="block text-sm font-medium text-slate-300 mb-1">
                            Método
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setStandaloneInterestMethod("Efectivo")}
                              className={`flex-1 py-2 px-2 rounded-md text-xs font-bold border ${standaloneInterestMethod === "Efectivo" ? "bg-emerald-600/20 text-emerald-400 border-emerald-500/50" : "bg-slate-700 text-slate-400 border-slate-600"}`}
                            >
                              Efectivo
                            </button>
                            <button
                              type="button"
                              onClick={() => setStandaloneInterestMethod("Banco")}
                              className={`flex-1 py-2 px-2 rounded-md text-xs font-bold border ${standaloneInterestMethod === "Banco" ? "bg-blue-600/20 text-blue-400 border-blue-500/50" : "bg-slate-700 text-slate-400 border-slate-600"}`}
                            >
                              Banco
                            </button>
                          </div>
                        </div>
                      </div>

                      <InputField
                        label="Notas (Opcional)"
                        name="standaloneInterestNotes"
                        type="text"
                        placeholder="Ej: Interés acordado de este mes..."
                        value={standaloneInterestNotes}
                        onChange={(e) => setStandaloneInterestNotes(e.target.value)}
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowManualInterestForm(false)}
                          className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmitting || !standaloneInterestAmount}
                          className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                          Guardar Interés
                        </button>
                      </div>
                    </form>
                  )}

                  {isPersonalFund && personalLoanInterestSummary.hasInterest && (
                    <div className="bg-slate-800/90 border border-amber-500/35 rounded-xl p-4 space-y-3 animate-fade-in">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <div className="p-2 rounded-lg bg-amber-500/15 text-amber-300 shrink-0 mt-0.5">
                            <RotateCcw size={16} />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-amber-200">
                              Interés previo detectado ({formatCurrency(personalLoanInterestSummary.totalInterest)})
                            </h4>
                            <p className="text-[11px] text-slate-300 mt-0.5">
                              Si este importe se calculó antes del modo 0% automático, puedes convertir todos los pagos anteriores a <strong>100% capital</strong> (0,00 € de interés) y añadir tu interés manual después.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowConvertZeroInterestPanel((prev) => !prev)}
                          className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-600/25 hover:bg-amber-600/40 text-amber-200 border border-amber-500/40 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {showConvertZeroInterestPanel ? "Cerrar" : "Pasar pagos a 0% interés"}
                        </button>
                      </div>

                      {showConvertZeroInterestPanel && (
                        <div className="pt-3 border-t border-slate-700/80 space-y-3">
                          <label className="flex items-start gap-2.5 text-xs text-slate-200 bg-slate-900/60 border border-slate-700 rounded-lg p-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={revertTreasuryOnConvert}
                              onChange={(e) => setRevertTreasuryOnConvert(e.target.checked)}
                              className="mt-0.5 accent-amber-500"
                            />
                            <span>
                              También descontar <strong>{formatCurrency(personalLoanInterestSummary.bankInterest + personalLoanInterestSummary.cashInterest)}</strong> de tu disponible en tesorería
                              {(personalLoanInterestSummary.bankInterest > 0 || personalLoanInterestSummary.cashInterest > 0) && (
                                <span className="block text-[11px] text-slate-400 mt-0.5">
                                  {personalLoanInterestSummary.bankInterest > 0 ? `Banco: -${formatCurrency(personalLoanInterestSummary.bankInterest)}` : ""}
                                  {personalLoanInterestSummary.bankInterest > 0 && personalLoanInterestSummary.cashInterest > 0 ? " · " : ""}
                                  {personalLoanInterestSummary.cashInterest > 0 ? `Efectivo: -${formatCurrency(personalLoanInterestSummary.cashInterest)}` : ""}
                                </span>
                              )}
                              <span className="block text-[10px] text-slate-400 mt-0.5">
                                Desmárcalo si prefieres dejar tu saldo actual de Banco/Efectivo tal como está.
                              </span>
                            </span>
                          </label>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowConvertZeroInterestPanel(false)}
                              className="px-3.5 py-2 text-xs font-bold text-slate-400 hover:text-white"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={handleConfirmConvertToZeroInterest}
                              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                              Confirmar conversión a 0%
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Liquidación Total Card */}
                  <div className="bg-gradient-to-r from-indigo-900/40 to-slate-800 border border-indigo-500/30 rounded-xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h4 className="text-indigo-400 font-bold flex items-center gap-2 text-lg">
                        <Check size={20} /> Liquidación Total
                      </h4>
                      <p className="text-sm text-slate-400 mt-1">
                        {isPersonalFund
                          ? `Monto total para cancelar la deuda completa: Capital (${formatCurrency(loan.remainingCapital)})${totalOverdueInterest > 0 || (loan.pendingInterest || 0) > 0 ? ` + Mora (${formatCurrency(totalOverdueInterest + (loan.pendingInterest || 0))})` : ''} (Sin interés automático).`
                          : `Monto total para cancelar la deuda completa: Capital (${formatCurrency(loan.remainingCapital)}) + Interés del período (${formatCurrency(currentMonthInterest)})${totalOverdueInterest > 0 || (loan.pendingInterest || 0) > 0 ? ` + Mora (${formatCurrency(totalOverdueInterest + (loan.pendingInterest || 0))})` : ''}.`}
                      </p>
                    </div>
                    <div className="text-left sm:text-right w-full sm:w-auto bg-slate-900/50 sm:bg-transparent p-3 sm:p-0 rounded-lg border border-slate-700/50 sm:border-none">
                      <p className="text-xs text-slate-500 uppercase font-bold mb-1 sm:hidden">
                        Total a Pagar
                      </p>
                      <p className="text-3xl font-bold text-white font-mono">
                        {formatCurrency(totalLiquidationAmount)}
                      </p>
                      <button
                        onClick={() => {
                          setActiveTab("payment");
                          setQuickAmount("full");
                        }}
                        className="mt-2 w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-lg transition-colors shadow-lg shadow-indigo-900/20"
                      >
                        Liquidar Préstamo
                      </button>
                    </div>
                  </div>

                  {/* Nueva Sección: Historial de Mora Informativo */}
                  <div className="bg-slate-800 p-5 rounded-xl border border-slate-700">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4">
                      <div>
                        <h4 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                          <Clock size={16} className="text-amber-400" />{" "}
                          Historial de Mora Informativo
                        </h4>
                        <p className="text-[10px] text-slate-500 uppercase font-bold mt-1">
                          Registro de meses no abonados (No afecta saldo contable)
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto items-stretch sm:items-center">
                        <div className="flex items-center bg-slate-900/60 rounded-xl border border-slate-700 overflow-hidden shadow-lg p-0.5 w-full sm:w-auto">
                          <select
                            value={msgType}
                            onChange={(e) => setMsgType(e.target.value as any)}
                            className="bg-transparent pl-3 pr-2 py-2 text-[10px] font-black text-slate-300 outline-none border-r border-slate-700 cursor-pointer hover:bg-slate-700/50 transition-colors flex-1 sm:flex-initial"
                          >
                            <option value="reminder_normal">📋 Recordatorio Pago</option>
                            <option value="recommended">⚠️ Mora Recomendado</option>
                            <option value="direct">⚠️ Mora Directo</option>
                            <option value="premium">⚠️ Mora Premium</option>
                          </select>
                          <button
                            onClick={handleCopyReport}
                            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold uppercase transition-all flex items-center justify-center gap-1.5 active:scale-95 rounded-lg ml-0.5 flex-1 sm:flex-initial cursor-pointer border border-slate-700"
                            title="Copiar Recordatorio"
                          >
                            <Copy size={14} /> Copiar
                          </button>
                          <button
                            onClick={handleShareReportWhatsApp}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold uppercase transition-all flex items-center justify-center gap-1.5 active:scale-95 rounded-lg ml-0.5 flex-1 sm:flex-initial cursor-pointer shadow-md"
                            title="Compartir por WhatsApp"
                          >
                            <Share2 size={14} /> WhatsApp
                          </button>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto">
                          <button
                            onClick={() => {
                              const nextStatus =
                                loan.status === LoanStatus.OVERDUE
                                  ? LoanStatus.PENDING
                                  : LoanStatus.OVERDUE;
                              handleUpdateLoan(loan.id, { status: nextStatus });
                              showToast(
                                `Estado del préstamo cambiado a ${nextStatus}`,
                                "info",
                              );
                            }}
                            className={`h-11 sm:h-auto px-3 py-2 rounded-xl text-[10px] font-extrabold uppercase transition-all flex items-center justify-center gap-1 border cursor-pointer active:scale-95 ${
                              loan.status === LoanStatus.OVERDUE
                                ? "bg-emerald-950/40 text-emerald-400 border-emerald-500/20 hover:bg-emerald-900/30"
                                : "bg-amber-950/40 text-amber-400 border-amber-500/20 hover:bg-amber-900/30"
                            }`}
                          >
                            {loan.status === LoanStatus.OVERDUE
                              ? "Quitar Vencido"
                              : "Marcar Vencido"}
                          </button>
                          
                          <button
                            onClick={() => {
                              if (!showManualOverdue) {
                                const today = new Date();
                                const monthNameLong = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(today);
                                const capitalizedMonth = monthNameLong.charAt(0).toUpperCase() + monthNameLong.slice(1);
                                setManualOverdueMonth(capitalizedMonth);
                                setManualOverdueYear(today.getFullYear());
                                
                                if (loan) {
                                  if (isPersonalFund) {
                                    setManualOverdueAmount("");
                                  } else {
                                    const { interest } = calculateMonthlyInterest(loan.remainingCapital, loan.interestRate);
                                    setManualOverdueAmount(interest.toFixed(2));
                                  }
                                }
                              }
                              setShowManualOverdue(!showManualOverdue);
                            }}
                            className="h-11 sm:h-auto px-3 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-bold rounded-xl uppercase border border-slate-600 transition-colors flex items-center justify-center cursor-pointer"
                          >
                            {showManualOverdue ? "Cerrar" : "+ Registro"}
                          </button>
                        </div>

                        {loan.overdueHistory &&
                          loan.overdueHistory.length > 0 && (
                            <button
                              onClick={() => {
                                showConfirmModal({
                                  title: "Limpiar Historial de Mora",
                                  message:
                                    "¿Estás seguro de que deseas borrar TODO el historial informativo de mora? Esta acción no se puede deshacer.",
                                  onConfirm: () =>
                                    handleClearOverdueHistory(loan.id),
                                  type: "danger",
                                });
                              }}
                              className="w-full sm:w-auto h-11 sm:h-auto px-3 py-2 bg-red-950/20 hover:bg-red-900/40 text-red-400 text-[10px] font-bold rounded-xl uppercase border border-red-500/30 transition-colors"
                            >
                              Limpiar Todo
                            </button>
                          )}
                      </div>
                    </div>

                    {showManualOverdue && (
                      <div className="mb-6 p-4 bg-slate-900/50 border border-slate-700 rounded-xl space-y-4 animate-fade-in-down">
                        <h5 className="text-xs font-bold text-slate-300 uppercase">
                          Registrar interés vencido manualmente
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <InputField
                            label="Mes"
                            name="month"
                            placeholder="Ej: Mayo"
                            value={manualOverdueMonth}
                            onChange={(e) =>
                              setManualOverdueMonth(e.target.value)
                            }
                          />
                          <InputField
                            label="Año"
                            name="year"
                            type="number"
                            value={String(manualOverdueYear)}
                            onChange={(e) =>
                              setManualOverdueYear(parseInt(e.target.value))
                            }
                          />
                          <InputField
                            label="Monto (€)"
                            name="amount"
                            type="number"
                            value={manualOverdueAmount}
                            onChange={(e) =>
                              setManualOverdueAmount(e.target.value)
                            }
                          />
                        </div>
                        <button
                          onClick={async () => {
                            const amount = parseFloat(manualOverdueAmount);
                            if (!manualOverdueMonth || isNaN(amount)) {
                              showToast(
                                "Complete los campos correctamente",
                                "error",
                              );
                              return;
                            }
                            await handleManualAddOverdue(
                              loan.id,
                              manualOverdueMonth,
                              manualOverdueYear,
                              amount,
                            );
                            setManualOverdueMonth("");
                            setManualOverdueAmount("");
                            setShowManualOverdue(false);
                          }}
                          className="w-full bg-primary-600 hover:bg-primary-500 text-white text-[10px] font-bold py-2 rounded uppercase transition-colors"
                        >
                          Confirmar registro manual
                        </button>
                      </div>
                    )}

                    {/* Suggestions Section */}
                    {currentSuggestions.length > 0 ? (
                      <div className="mb-6 space-y-3">
                        <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-widest font-mono">
                          ⚠️ Moras Detectadas Pendientes de Registrar
                        </h4>
                        {currentSuggestions.map((suggestion, sIdx) => (
                          <div key={sIdx} className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl animate-pulse-slow flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                              <div className="p-1.5 bg-amber-500/20 rounded-full text-amber-500 mt-0.5">
                                <AlertTriangle size={15} />
                              </div>
                              <div>
                                <h5 className="text-[13px] font-black text-amber-200 font-heading">
                                  Mora del periodo: <span className="text-white underline decoration-amber-500">{suggestion.monthName}</span>
                                </h5>
                                <p className="text-[10px] text-amber-400/80 mt-0.5">
                                  Importe calculado: <span className="font-extrabold text-[#f59e0b]">{formatCurrency(suggestion.amount)}</span>
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  handleConfirmOverdue(loan.id, suggestion, 'pendiente')
                                }
                                className="bg-amber-600 hover:bg-amber-500 text-stone-950 text-[10px] font-extrabold py-1.5 px-3 rounded-lg transition-all shadow-md shadow-amber-900/10 flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Check size={12} /> Registrar
                              </button>
                              <button
                                onClick={() =>
                                  handleConfirmOverdue(loan.id, suggestion, 'anulado')
                                }
                                className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-extrabold py-1.5 px-3 rounded-lg transition-all border border-slate-600 flex items-center justify-center gap-1 cursor-pointer"
                              >
                                🤝 Perdonar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      // IF NOT SUGGESTED BUT PENDING IN UI (Current Month Fallback)
                      (() => {
                        const now = new Date();
                        const currentMonthName = now.toLocaleDateString('es-ES', { month: 'long' });
                        const currentYear = now.getFullYear();
                        
                        const hasPaidThisMonth = loan.paymentHistory?.some(p => {
                          const d = new Date(p.date);
                          return d.getMonth() === now.getMonth() && d.getFullYear() === currentYear;
                        });
                        
                        const alreadyInHistory = loan.overdueHistory?.some(oh => 
                          oh.monthName.toLowerCase() === currentMonthName.toLowerCase() && oh.year === currentYear
                        );

                        const loanStartDate = new Date(loan.startDate);
                        // Hide current month block if the loan start date is completely in the future
                        const isLoanInFuture = loanStartDate.getTime() > now.getTime();

                        if (!isPersonalFund && !hasPaidThisMonth && !alreadyInHistory && !isLoanInFuture) {
                          const { interest } = calculateMonthlyInterest(loan.remainingCapital, loan.interestRate);
                          return (
                            <div className="mb-6 p-4 bg-slate-800/80 border border-slate-700/50 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-slate-700 rounded-lg text-slate-400">
                                  <Calendar size={18} />
                                </div>
                                <div>
                                  <h5 className="text-xs font-bold text-slate-200 uppercase tracking-tight">Estado de <span className="text-primary-400">{currentMonthName.toUpperCase()}</span></h5>
                                  <p className="text-[10px] text-red-400 font-black uppercase">Pendiente de Registro o Cobro</p>
                                </div>
                              </div>
                              <div className="flex gap-2 w-full sm:w-auto">
                                <button
                                  onClick={async() => {
                                      try {
                                        await handleConfirmOverdue(loan.id, {
                                            monthName: `${currentMonthName} ${currentYear}`,
                                            amount: interest,
                                            accrualDate: now.toISOString()
                                        }, 'anulado');
                                        showToast(`${currentMonthName} perdonado correctamente.`, 'success');
                                      } catch (err) {
                                        showToast('Error al perdonar.', 'error');
                                      }
                                  }}
                                  className="flex-1 sm:flex-none bg-amber-600/20 hover:bg-amber-600 text-amber-500 hover:text-white text-[10px] font-bold px-4 py-2 rounded-lg border border-amber-500/30 transition-all flex items-center justify-center gap-1 active:scale-95"
                                >
                                  🤝 Perdonar Registro {currentMonthName.substring(0,3).toUpperCase()}
                                </button>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      })()
                    )}

                    {!loan.overdueHistory ||
                    loan.overdueHistory.length === 0 ? (
                      <div className="text-center py-6 bg-slate-900/30 rounded-lg border border-dashed border-slate-700">
                        <p className="text-xs text-slate-500 italic">
                          No hay registros de mora para este préstamo.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {loan.overdueHistory.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-900/60 rounded-xl border border-slate-700/50 hover:border-slate-600 transition-all gap-4 group"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`p-2 rounded-xl flex-shrink-0 ${
                                  item.status === "pendiente"
                                    ? "bg-red-500/10 text-red-400 border border-red-500/25"
                                    : item.status === "reclamado"
                                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/25"
                                      : "bg-slate-800 text-slate-400 border border-slate-700"
                                }`}
                              >
                                {item.status === "pendiente" ? (
                                  <AlertTriangle size={16} />
                                ) : item.status === "reclamado" ? (
                                  <Check size={16} />
                                ) : (
                                  <X size={16} />
                                )}
                              </div>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-black text-slate-100">
                                    {item.monthName} {item.year}
                                  </p>
                                  <span
                                    className={`text-[8px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                                      item.status === "pendiente"
                                        ? "bg-red-500/20 text-red-400 border border-red-500/30"
                                        : item.status === "reclamado"
                                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                    }`}
                                  >
                                    {item.status === "pendiente"
                                      ? "Deuda de Mora"
                                      : item.status === "reclamado"
                                        ? "Mora Cobrada"
                                        : "Mora Perdonada / Anulada"}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Importe:{" "}
                                  <span className="font-extrabold text-slate-200">
                                    {formatCurrency(item.amount)}
                                  </span>
                                </p>
                              </div>
                            </div>
                            
                            {/* Segmented active/toggle state bar styled perfectly for touch/mobile */}
                            <div className="grid grid-cols-4 sm:flex items-center gap-1.5 w-full sm:w-auto mt-1 sm:mt-0 pt-3 sm:pt-0 border-t border-slate-800/60 sm:border-0">
                              <button
                                onClick={() =>
                                  handleToggleOverdueStatus(
                                    loan.id,
                                    item.id,
                                    "pendiente",
                                  )
                                }
                                title="Marcar este mes como Mora Pendiente"
                                className={`h-10 sm:h-auto px-2 sm:px-2.5 py-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1 active:scale-95 border cursor-pointer ${
                                  item.status === "pendiente"
                                    ? "bg-red-500 text-white border-red-400 shadow-lg shadow-red-900/30"
                                    : "bg-slate-800 text-slate-400 border-slate-700/85 hover:bg-slate-700 hover:text-slate-200"
                                }`}
                              >
                                Mora
                              </button>
                              <button
                                onClick={() =>
                                  handleToggleOverdueStatus(
                                    loan.id,
                                    item.id,
                                    "reclamado",
                                  )
                                }
                                title="Marcar este interés como cobrado con éxito"
                                className={`h-10 sm:h-auto px-2 sm:px-2.5 py-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1 active:scale-95 border cursor-pointer ${
                                  item.status === "reclamado"
                                    ? "bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-950/30"
                                    : "bg-slate-800 text-slate-400 border-slate-700/85 hover:bg-slate-700 hover:text-slate-200"
                                }`}
                              >
                                Cobro
                              </button>
                              <button
                                onClick={() =>
                                  handleToggleOverdueStatus(
                                    loan.id,
                                    item.id,
                                    "anulado",
                                  )
                                }
                                title="Perdonar mora al deudor inmediatamente"
                                className={`h-10 sm:h-auto px-2 sm:px-2.5 py-2 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1 active:scale-95 border cursor-pointer ${
                                  item.status === "anulado"
                                    ? "bg-amber-600 text-stone-950 border-amber-500 font-extrabold shadow-lg shadow-amber-950/30"
                                    : "bg-amber-950/40 text-amber-400 border-amber-500/20 hover:bg-amber-900/30"
                                }`}
                              >
                                Perdón
                              </button>
                              <button
                                onClick={() => {
                                  showConfirmModal({
                                    title: "Eliminar Registro de Mora",
                                    message: `¿Eliminar completamente el registro de ${item.monthName} ${item.year}?`,
                                    onConfirm: () =>
                                      handleDeleteOverdueMonth(
                                        loan.id,
                                        item.id,
                                      ),
                                    type: "warning",
                                  });
                                }}
                                title="Eliminar registro"
                                className="h-10 sm:h-8 px-2 sm:px-2.5 py-2 sm:py-1 rounded-lg bg-red-900/20 hover:bg-red-900/30 text-red-400 hover:text-red-300 transition-all flex items-center justify-center border border-red-500/10 active:scale-95 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Explicación de impacto contable - Limpio y visible */}
                        <div className="bg-amber-500/5 border border-amber-500/10 rounded-xl p-3.5 text-left mt-2">
                          <p className="text-[10px] text-amber-400/95 leading-relaxed font-sans">
                            💡 <strong>EFECTO CONTABLE DEL PERDÓN:</strong> Al
                            seleccionar{" "}
                            <span className="font-extrabold text-[#f59e0b]">
                              "🤝 Perdonar Mora"
                            </span>
                            , el sistema resta el importe del interés pendiente
                            del cliente de forma inmediata para que no deba esa
                            cantidad. Al hacerlo con este botón se garantiza una
                            remisión totalmente limpia que{" "}
                            <strong>
                              no genera flujos de dinero ficticios en la caja ni
                              altera la contabilidad general de la empresa
                            </strong>
                            .
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 h-full">
                      <h4 className="text-sm font-bold text-slate-300 mb-4 flex items-center gap-2">
                        <FileText size={16} /> Notas del Préstamo
                      </h4>
                      <div className="bg-slate-900/50 p-3 rounded-lg min-h-[100px] text-sm text-slate-400 italic border border-slate-700/50">
                        {loan.notes ||
                          "No hay notas registradas para este préstamo."}
                      </div>
                    </div>

                    <div className="bg-gradient-to-br from-slate-800 to-slate-800 p-5 rounded-xl border border-slate-700 flex flex-col justify-center items-center text-center">
                      <div className="mb-3 p-3 bg-green-500/10 rounded-full text-green-400">
                        <Banknote size={32} />
                      </div>
                      <h4 className="font-bold text-white mb-1">
                        Acción Rápida
                      </h4>
                      <p className="text-xs text-slate-400 mb-4">
                        Registrar un nuevo cobro para este cliente.
                      </p>
                      <button
                        onClick={() => setActiveTab("payment")}
                        className="px-6 py-2 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg shadow-lg transition-all transform hover:scale-105"
                      >
                        Ir a Pagos
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: PAGOS */}
              {activeTab === "payment" && (
                <div className="max-w-xl mx-auto space-y-6 animate-fade-in">
                  <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl">
                    <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                      <Banknote className="text-green-400" /> Registrar Nuevo
                      Cobro
                    </h3>

                    <div className="flex gap-2 mb-6 items-stretch">
                      {isPersonalFund ? (
                        <div className="flex-1 py-3 px-3 bg-amber-500/10 rounded-lg text-[10px] sm:text-xs font-bold text-amber-300 border border-amber-500/30 flex items-center justify-center text-center">
                          Fondo Personal · 0% interés automático
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQuickAmount("interest")}
                          className="flex-1 py-3 px-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-[10px] sm:text-xs font-bold text-slate-300 transition-colors border border-slate-600"
                        >
                          Cuota Interés ({formatCurrency(
                            (pendingInterestDisplay + totalOverdueInterest) > 0 
                              ? (pendingInterestDisplay + totalOverdueInterest) 
                              : currentMonthInterest
                          )})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQuickAmount("full")}
                        className="flex-1 py-3 px-2 bg-indigo-600/30 hover:bg-indigo-600/40 text-indigo-300 rounded-lg text-[10px] sm:text-xs font-bold transition-colors border border-indigo-500/40"
                      >
                        Liquidar Total ({formatCurrency(totalLiquidationAmount + (isPersonalFund ? (Math.max(0, parseFloat(manualInterestAmount) || 0)) : 0))})
                      </button>
                    </div>

                    <form onSubmit={handlePaymentSubmit} className="space-y-6">
                      <MoneyInput
                        label="Monto Recibido"
                        value={paymentAmount}
                        onChange={setPaymentAmount}
                        autoFocus
                      />

                      {isPersonalFund && (
                        <div className="bg-amber-500/10 border border-amber-500/25 rounded-lg p-3 space-y-1.5">
                          <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider">
                            Interés Manual (€) — Opcional
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={manualInterestAmount}
                            onChange={(e) => setManualInterestAmount(e.target.value)}
                            className="w-full px-3 py-2 border border-amber-500/30 rounded-lg bg-slate-800 text-white font-bold font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                          />
                          <p className="text-[11px] text-slate-300">
                            Déjalo vacío o en 0 para que todo el cobro se reste íntegro al capital.
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                            Método de Pago
                          </label>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("Efectivo")}
                              className={`flex-1 py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 border ${paymentMethod === "Efectivo" ? "bg-emerald-600/20 text-emerald-400 border-emerald-500/50" : "bg-slate-700 text-slate-400 border-slate-600"}`}
                            >
                              <Banknote size={16} /> Efectivo
                            </button>
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("Banco")}
                              className={`flex-1 py-2 px-1 rounded-lg text-xs font-bold flex flex-col items-center gap-1 border ${paymentMethod === "Banco" ? "bg-blue-600/20 text-blue-400 border-blue-500/50" : "bg-slate-700 text-slate-400 border-slate-600"}`}
                            >
                              <CreditCard size={16} /> Banco
                            </button>
                          </div>
                        </div>
                        <InputField
                          label="Fecha"
                          name="date"
                          type="date"
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                        />
                      </div>

                      <div className="bg-slate-900/50 p-3 rounded-lg border border-slate-600/50">
                        <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">
                          Nuevo Saldo
                        </p>
                        <p className="text-lg font-bold text-white font-mono">
                          {formatCurrency(
                            paymentPreview?.newBalance ?? loan.remainingCapital,
                          )}
                        </p>
                      </div>

                      {paymentPreview && (
                        <div className="text-xs space-y-1 px-2">
                          {isPersonalFund ? (
                            paymentPreview.regularInterestPaid > 0 ? (
                              <div className="flex justify-between text-amber-400 font-bold bg-amber-400/5 px-2 py-1 rounded">
                                <span>Interés Manual:</span>
                                <span className="font-mono">
                                  -{formatCurrency(paymentPreview.regularInterestPaid)}
                                </span>
                              </div>
                            ) : (
                              <div className="flex justify-between text-emerald-400/90 bg-emerald-500/5 px-2 py-1 rounded">
                                <span>Interés Automático (Fondo Personal):</span>
                                <span className="font-mono">0,00 €</span>
                              </div>
                            )
                          ) : (
                            paymentPreview.regularInterestPaid > 0 && (
                              <div className="flex justify-between text-amber-400 font-bold bg-amber-400/5 px-2 py-1 rounded">
                                <span>
                                  Cobro Interés Mensual ({loan.interestRate}%):
                                </span>
                                <span className="font-mono">
                                  -
                                  {formatCurrency(
                                    paymentPreview.regularInterestPaid,
                                  )}
                                </span>
                              </div>
                            )
                          )}
                          <div className="flex justify-between text-slate-400">
                            <span>Aplica a Capital:</span>
                            <span className="text-blue-400 font-mono">
                              {formatCurrency(paymentPreview.capitalPart)}
                            </span>
                          </div>
                        </div>
                      )}

                      <textarea
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        placeholder="Notas opcionales del pago..."
                        rows={2}
                        className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-slate-200 text-sm resize-none focus:ring-2 focus:ring-primary-500 outline-none"
                      />

                      <button
                        type="submit"
                        disabled={!paymentAmount || isSubmitting}
                        className="w-full py-4 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl shadow-lg shadow-green-900/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-lg transition-transform active:scale-95"
                      >
                        {isSubmitting ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Check />
                        )}
                        CONFIRMAR COBRO
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {activeTab === "history" && (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-2">
                    <h3 className="font-bold text-slate-200">
                      Historial de Transacciones
                    </h3>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() =>
                          setShowInterestCovered(!showInterestCovered)
                        }
                        className={`flex items-center gap-2 px-3 py-1.5 rounded bg-slate-800 border transition-all ${
                          showInterestCovered
                            ? "border-amber-500/50 text-amber-400"
                            : "border-slate-700 text-slate-400 hover:border-slate-600"
                        }`}
                      >
                        <div
                          className={`w-8 h-4 rounded-full relative transition-colors ${showInterestCovered ? "bg-amber-500" : "bg-slate-600"}`}
                        >
                          <div
                            className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${showInterestCovered ? "left-4.5" : "left-0.5"}`}
                          />
                        </div>
                        <span className="text-[10px] font-bold uppercase">
                          Interés Cubierto
                        </span>
                      </button>
                      <button
                        onClick={() =>
                          generateLoanHistoryPDF(loan, showInterestCovered)
                        }
                        className="text-xs flex items-center gap-1 bg-slate-700 px-3 py-1.5 rounded hover:bg-slate-600 text-white transition-colors"
                      >
                        <FileDown size={14} /> Exportar PDF
                      </button>
                    </div>
                  </div>
                  <PaymentHistory loan={loan} />
                </div>
              )}

              {activeTab === "edit" && (
                <div className="max-w-3xl mx-auto space-y-6 animate-fade-in pb-10">
                  <div className="bg-red-900/10 border border-red-500/20 p-4 rounded-xl flex items-start gap-3">
                    <AlertTriangle className="text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm text-red-200 font-bold mb-1">
                        Modo Edición Avanzada
                      </p>
                      <p className="text-xs text-red-300/80">
                        Ten cuidado al modificar estos datos. Los ajustes de
                        saldo generan automáticamente un registro en el
                        historial para mantener la contabilidad.
                      </p>
                    </div>
                  </div>

                  {/* Unified Form for better submission handling */}
                  <form onSubmit={handleUpdateSubmit} className="space-y-6">
                    {/* SECCIÓN 1: DATOS DEL PRÉSTAMO */}
                    <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 space-y-4">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-700 pb-2">
                        <Banknote size={20} className="text-green-400" />
                        Datos del Préstamo
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div className="relative">
                          <InputField
                            label="Capital Inicial (€)"
                            name="amount"
                            type="number"
                            value={String(loanFormData.amount || "")}
                            onChange={(e) =>
                              setLoanFormData({
                                ...loanFormData,
                                amount: Number(e.target.value),
                              })
                            }
                            step="0.01"
                          />
                          {hasHistory && (
                            <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center rounded border border-slate-600 cursor-not-allowed">
                              <span className="text-xs text-slate-300 flex items-center gap-1 font-bold bg-slate-900 px-2 py-1 rounded-full border border-slate-700">
                                <Lock size={12} /> Bloqueado por Historial
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Safe Balance Adjustment */}
                        <div className="relative">
                          <label className="block text-sm font-medium text-slate-300 mb-1">
                            Capital Pendiente (€)
                          </label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <input
                                type="number"
                                value={String(
                                  loanFormData.remainingCapital || "",
                                )}
                                readOnly
                                className="w-full px-3 py-2 border border-slate-600 rounded-lg shadow-sm bg-slate-900/50 text-slate-400 cursor-not-allowed font-mono"
                              />
                              <Lock
                                size={16}
                                className="absolute right-3 top-3 text-slate-500"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setShowCorrectionInput(!showCorrectionInput);
                                setShowCondonationPanel(false);
                              }}
                              className={`px-3 py-2 rounded-lg border transition-all ${
                                showCorrectionInput
                                  ? "bg-slate-600 text-white border-white"
                                  : "bg-slate-700 hover:bg-slate-600 text-slate-300 border-slate-600"
                              }`}
                              title="Corregir Capital Manualmente"
                            >
                              <RotateCcw size={18} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowCondonationPanel(!showCondonationPanel);
                                setShowCorrectionInput(false);
                              }}
                              className={`px-3 py-2 text-xs font-extrabold rounded-lg border flex items-center gap-1.5 transition-all ${
                                showCondonationPanel
                                  ? "bg-amber-600 hover:bg-amber-500 text-stone-950 border-amber-400 font-extrabold shadow-sm animate-pulse"
                                  : "bg-amber-950/45 text-amber-400 hover:bg-amber-900/40 border-amber-500/20"
                              }`}
                              title="Perdonar (Condonar) Capital de Deuda por % o Total"
                            >
                              🤝 Condonar Capital
                            </button>
                          </div>
                        </div>

                        {showCorrectionInput && (
                          <div className="sm:col-span-2 bg-slate-900/50 p-4 rounded-lg border border-slate-600 animate-fade-in-down">
                            <h4 className="text-sm font-bold text-slate-200 mb-3">
                              Corrección de Saldo Segura
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                              <InputField
                                label="Nuevo Saldo Real (€)"
                                name="newBalance"
                                type="number"
                                value={correctionBalance}
                                onChange={(e) =>
                                  setCorrectionBalance(e.target.value)
                                }
                              />
                              <InputField
                                label="Motivo del Ajuste"
                                name="reason"
                                type="text"
                                value={correctionReason}
                                onChange={(e) =>
                                  setCorrectionReason(e.target.value)
                                }
                                placeholder="Ej: Error de cálculo, Descuento..."
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowCorrectionInput(false)}
                                className="px-3 py-2 text-xs font-bold text-slate-400 hover:text-white"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={handleCorrectionSubmit}
                                disabled={isSubmitting}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-lg flex items-center gap-2"
                              >
                                {isSubmitting ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Save size={12} />
                                )}{" "}
                                Aplicar Corrección
                              </button>
                            </div>
                          </div>
                        )}

                        {showCondonationPanel && (
                          <div className="sm:col-span-2 bg-slate-900/50 p-5 rounded-xl border border-amber-500/25 animate-fade-in-down space-y-4">
                            <div className="flex items-start gap-2 border-b border-slate-800 pb-2">
                              <span className="text-xl">🤝</span>
                              <div>
                                <h4 className="text-sm font-black text-amber-400 font-heading">
                                  Condonación Directa de Capital (Opción C)
                                </h4>
                                <p className="text-[10px] text-slate-400">
                                  Configura el porcentaje o cantidad de capital a perdonar formalmente de forma no contable.
                                </p>
                              </div>
                            </div>

                            {/* Info warning box */}
                            <div className="bg-amber-500/5 border border-amber-500/10 rounded-lg p-3">
                              <p className="text-[10px] text-amber-400 leading-relaxed font-sans">
                                💡 <strong>PROTECCIÓN CONTABLE DEL COBRO:</strong> El descuento se deduce
                                de manera directa en el saldo deudor del cliente. El sistema creará un ajuste de
                                amortización con <strong>importe cobrado de €0</strong>, garantizando que{" "}
                                <strong>no se altere el dinero real de caja</strong> ni se registren flujos ficticios de entrada.
                              </p>
                            </div>

                            {/* Condonation percentage options */}
                            <div>
                              <label className="block text-2xs uppercase tracking-wider font-extrabold text-slate-400 mb-1.5 font-mono">
                                Selecciona el Porcentaje a Condonar
                              </label>
                              <div className="grid grid-cols-4 gap-2 mb-3">
                                {[10, 25, 50, 100].map((pct) => (
                                  <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setCondonationPercent(pct)}
                                    className={`py-2 rounded-lg text-xs font-bold transition-all border ${
                                      condonationPercent === pct
                                        ? "bg-amber-500/25 text-amber-400 border-amber-500/40 font-extrabold"
                                        : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-750"
                                    }`}
                                  >
                                    {pct}% {pct === 100 ? "(Total)" : ""}
                                  </button>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-2xs uppercase tracking-wider font-extrabold text-slate-400 mb-1.5 font-mono">
                                    Porcentaje Personalizado (%)
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    placeholder="Ej: 15"
                                    value={condonationPercent === "custom" ? customCondonationPercent : ""}
                                    onChange={(e) => {
                                      setCondonationPercent("custom");
                                      setCustomCondonationPercent(e.target.value);
                                    }}
                                    className="w-full px-3 py-2 border border-slate-600 rounded-lg shadow-sm bg-slate-900/50 text-slate-200 text-xs font-mono"
                                  />
                                </div>

                                {/* Preview box */}
                                <div className="bg-[#1c1816]/30 border border-amber-500/10 p-3 rounded-lg flex flex-col justify-center">
                                  <span className="text-[10px] text-slate-400 block tracking-tight">Cantidad a perdonar:</span>
                                  <span className="text-sm font-black text-amber-500 font-mono mt-0.5">
                                    {(() => {
                                      const pctValue = condonationPercent === "custom" ? parseFloat(customCondonationPercent) : condonationPercent;
                                      if (isNaN(pctValue as number) || (pctValue as number) <= 0 || (pctValue as number) > 100) return formatCurrency(0);
                                      return formatCurrency((loan.remainingCapital * (pctValue as number)) / 100);
                                    })()}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block tracking-tight mt-1">Nuevo capital pendiente final:</span>
                                  <span className="text-xs font-bold text-slate-300 font-mono mt-0.5 animate-pulse">
                                    {(() => {
                                      const pctValue = condonationPercent === "custom" ? parseFloat(customCondonationPercent) : condonationPercent;
                                      if (isNaN(pctValue as number) || (pctValue as number) <= 0 || (pctValue as number) > 100) return formatCurrency(loan.remainingCapital);
                                      const condoned = (loan.remainingCapital * (pctValue as number)) / 100;
                                      return formatCurrency(Math.max(0, loan.remainingCapital - condoned));
                                    })()}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Condonation Notes */}
                            <div>
                              <label className="block text-2xs uppercase tracking-wider font-extrabold text-slate-400 mb-1 font-mono">
                                Justificante o Motivo
                              </label>
                              <input
                                type="text"
                                placeholder="Ej: Acuerdo mutuo de condonación, liquidación voluntaria..."
                                value={condonationNotes}
                                onChange={(e) => setCondonationNotes(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-600 rounded-lg shadow-sm bg-slate-900/50 text-slate-200 text-xs"
                              />
                            </div>

                            {/* Action Buttons */}
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                              <button
                                type="button"
                                onClick={() => setShowCondonationPanel(false)}
                                className="px-3 py-1.5 text-xs font-bold text-slate-400 hover:text-white"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={handleCondonationSubmit}
                                className="px-4 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-450 text-stone-950 rounded-lg shadow transition-colors flex items-center gap-1 cursor-pointer"
                              >
                                {isSubmitting ? (
                                  <>
                                    <Loader2 size={12} className="animate-spin" /> Procesando...
                                  </>
                                ) : (
                                  <>
                                    <Save size={12} /> Confirmar Condonación
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                          <InputField
                            label="Tasa Interés Mensual (%)"
                            name="monthlyInterestRate"
                            type="number"
                            value={String(((loanFormData.interestRate || 0) / 12).toFixed(2).replace(/\.00$/, ''))}
                            onChange={(e) =>
                              setLoanFormData({
                                ...loanFormData,
                                interestRate: Number(e.target.value) * 12,
                              })
                            }
                            step="0.1"
                          />
                          <InputField
                            label="Tasa Interés Anual (%)"
                            name="interestRate"
                            type="number"
                            value={String(loanFormData.interestRate || "")}
                            onChange={(e) =>
                              setLoanFormData({
                                ...loanFormData,
                                interestRate: Number(e.target.value),
                              })
                            }
                            step="0.01"
                          />
                        </div>
                        {isPersonalFund && (
                          <p className="sm:col-span-2 text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                            Este préstamo es de <strong>Fondo Personal</strong>: el sistema aplica <strong>0% de interés automático</strong> por defecto. Puedes registrar interés manualmente cuando lo desees desde las pestañas <strong>Gestión</strong> o <strong>Cobrar</strong>.
                          </p>
                        )}
                        <InputField
                          label="Plazo (Meses)"
                          name="term"
                          type="number"
                          value={String(loanFormData.term || "")}
                          onChange={(e) =>
                            setLoanFormData({
                              ...loanFormData,
                              term: Number(e.target.value),
                            })
                          }
                        />
                        <InputField
                          label="Fecha Inicio"
                          name="startDate"
                          type="date"
                          value={String(loanFormData.startDate || "")}
                          onChange={(e) =>
                            setLoanFormData({
                              ...loanFormData,
                              startDate: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    {/* SECCIÓN 2: DATOS DEL CLIENTE */}
                    <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 space-y-4">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-700 pb-2">
                        <User size={20} className="text-blue-400" />
                        Datos del Cliente
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div className="sm:col-span-2">
                          <InputField
                            label="Nombre Completo"
                            name="name"
                            type="text"
                            value={clientFormData.name || ""}
                            onChange={(e) =>
                              setClientFormData({
                                ...clientFormData,
                                name: e.target.value,
                              })
                            }
                          />
                        </div>
                        <InputField
                          label="DNI / NIE"
                          name="idNumber"
                          type="text"
                          value={clientFormData.idNumber || ""}
                          onChange={(e) =>
                            setClientFormData({
                              ...clientFormData,
                              idNumber: e.target.value,
                            })
                          }
                        />
                        <InputField
                          label="Teléfono"
                          name="phone"
                          type="text"
                          value={clientFormData.phone || ""}
                          onChange={(e) =>
                            setClientFormData({
                              ...clientFormData,
                              phone: e.target.value,
                            })
                          }
                        />
                        <div className="sm:col-span-2">
                          <InputField
                            label="Dirección"
                            name="address"
                            type="text"
                            value={clientFormData.address || ""}
                            onChange={(e) =>
                              setClientFormData({
                                ...clientFormData,
                                address: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div className="pt-4 flex flex-col sm:flex-row justify-between items-center border-t border-slate-700 mt-4 gap-4 pb-2">
                        <button
                          type="button"
                          onClick={onDelete}
                          className="text-red-400 text-sm flex items-center gap-2 hover:bg-red-500/10 px-3 py-2 rounded transition-colors w-full sm:w-auto justify-center"
                          title="Elimina el registro de la base de datos"
                        >
                          <Trash2 size={16} /> Borrar Registro del Préstamo
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="px-8 py-3 bg-primary-600 text-white font-bold rounded-lg hover:bg-primary-500 shadow-lg w-full sm:w-auto flex items-center justify-center gap-2"
                        >
                          {isSubmitting ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Save />
                          )}
                          Guardar Cambios
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB: SEGURIDAD (Zona de Peligro) */}
              {activeTab === "security" && (
                <div className="space-y-6 animate-fade-in p-2">
                  <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2 mb-4">
                      <Lock size={24} className="text-red-500" />
                      Seguridad y Borrado Crítico
                    </h3>

                    <div className="p-6 bg-red-950/20 border border-red-500/20 rounded-2xl">
                      <div className="flex items-start gap-4 mb-6">
                        <div className="p-3 bg-red-500/20 text-red-500 rounded-xl">
                          <Trash2 size={24} />
                        </div>
                        <div>
                          <h4 className="text-red-400 font-bold uppercase tracking-widest text-sm mb-1">
                            Borrado Clean
                          </h4>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            Opción restringida con contraseña (
                            <span className="font-mono text-white select-all">
                              bn8237
                            </span>
                            ). Elimina al cliente y revierte todos sus préstamos
                            y pagos de la contabilidad global. Úsalo solo para
                            registros de prueba.
                          </p>
                        </div>
                      </div>

                      {showCleanDeleteConfirm ? (
                        <div className="space-y-4 animate-fade-in-down py-4 border-t border-red-500/10">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">
                              Contraseña de Seguridad
                            </label>
                            <div className="relative">
                              <input
                                type="password"
                                placeholder="Ingrese la contraseña"
                                value={cleanDeletePassword}
                                onChange={(e) =>
                                  setCleanDeletePassword(e.target.value)
                                }
                                className="w-full bg-slate-900 border border-red-500/30 rounded-xl px-4 py-3 text-sm text-white focus:ring-2 focus:ring-red-500 outline-none"
                                autoFocus
                              />
                            </div>
                          </div>
                          <div className="flex gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setShowCleanDeleteConfirm(false);
                                setCleanDeletePassword("");
                              }}
                              className="flex-1 py-3 text-xs font-bold text-slate-500 hover:text-slate-300 transition-colors uppercase"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={onCleanDelete}
                              className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl transition-colors uppercase shadow-lg shadow-red-900/40"
                            >
                              Confirmar Borrado
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowCleanDeleteConfirm(true)}
                          className="w-full px-6 py-4 border border-red-500/30 text-red-500 hover:bg-red-500/10 rounded-2xl text-xs font-bold uppercase transition-all"
                        >
                          Activar Borrado Clean
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoanDetailsModal;
