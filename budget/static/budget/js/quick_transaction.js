// Quick Transaction Form Handler

function updateRequiredFields() {
  ["block-expense", "block-income", "block-transfer"].forEach((blockId) => {
    const block = document.getElementById(blockId);
    if (!block) return;

    const isHidden = block.classList.contains("hidden");
    const fields = block.querySelectorAll("select, input");

    fields.forEach((field) => {
      if (isHidden) {
        if (field.hasAttribute("required")) {
          field.removeAttribute("required");
          field.setAttribute("data-was-required", "true");
        }
      } else {
        if (field.getAttribute("data-was-required") === "true") {
          field.setAttribute("required", "required");
          field.removeAttribute("data-was-required");
        }
      }
    });
  });
}

function initQuickTransactionForm() {
  if (typeof initTomSelects === "function") {
    initTomSelects();
  }

  window._lastCatId = undefined;

  const configEl = document.getElementById("quick-tx-modal-config");
  const isEditMode = configEl ? configEl.dataset.isEdit === "true" : false;
  const initialTxType = configEl ? configEl.dataset.initialType : "EXPENSE";

  const displayAmountInput = document.getElementById("total_amount_display");
  const hiddenTotalAmountInput = document.getElementById("total_amount");
  const refundHint = document.getElementById("refund-hint");

  const categorySelect = document.querySelector('select[name="expense_category"]');
  const mainSelect =
    document.querySelector('select[name="expense_account"]') ||
    document.querySelector('select[name="ui_main_account"]');
  const fallbackSelect =
    document.querySelector('select[name="tr_fallback_account"]') ||
    document.querySelector('select[name="ui_fallback_account"]');
  const splitBreakdown = document.getElementById("tr-split-breakdown");
  const trFallbackWrapper = document.getElementById("tr-fallback-wrapper");
  const trAmountInput = document.getElementById("meal_voucher_amount_input");
  const hiddenTrAccountId = document.getElementById("meal_voucher_account_id");
  const hiddenTrAmount = document.getElementById("meal_voucher_amount");
  const trMaxBadge = document.getElementById("tr-max-badge");
  const formEl = document.getElementById("quick-transaction-form");

  function autoResizeAmount() {
    if (!displayAmountInput) return;
    const length = displayAmountInput.value.length || 4;
    displayAmountInput.style.width = `${length + 0.5}ch`;
  }

  function getTrAccount(accId) {
    if (!window.trAccountsInfo || !accId) return null;
    return window.trAccountsInfo.find((acc) => acc.id === accId);
  }

  window.updateTrLogic = function () {
    const txTypeEl = document.querySelector('input[name="tx_type"]:checked');
    if (!txTypeEl) return;
    const txType = txTypeEl.value;

    if (!mainSelect || !window.trAccountsInfo) return;

    const catId = categorySelect ? categorySelect.value : "";
    const isEligible = window.catTrMap && window.catTrMap[catId] === true;

    // --- 1. AUTO-SÉLECTION DU COMPTE TR AU CHANGEMENT DE CATÉGORIE ---
    if (txType === "EXPENSE" && isEligible && window.trAccountsInfo.length > 0) {
      if (window._lastCatId !== catId) {
        window._lastCatId = catId; // On mémorise pour éviter une boucle infinie

        const currentVal = mainSelect.tomselect ? mainSelect.tomselect.getValue() : mainSelect.value;
        const isCurrentlyTr = window.trAccountsInfo.some((tr) => tr.id === currentVal);

        if (!isCurrentlyTr) {
          // Cherche un compte TR avec du solde dispo
          const availableTr = window.trAccountsInfo.find((tr) => tr.remaining > 0);
          if (availableTr) {
            if (mainSelect.tomselect) {
              if (!mainSelect.tomselect.options[availableTr.id]) {
                mainSelect.tomselect.addOption({ value: availableTr.id, text: availableTr.name });
              }
              mainSelect.tomselect.setValue(availableTr.id);
            } else {
              mainSelect.value = availableTr.id;
              mainSelect.dispatchEvent(new Event("change"));
            }
            // On sort ici pour laisser le onChange de TomSelect relancer updateTrLogic() proprement
            return;
          }
        }
      }
    } else {
      window._lastCatId = catId;
    }

    // --- 2. ACTIVER / DÉSACTIVER LES OPTIONS TR PROPREMENT ---
    window.trAccountsInfo.forEach((trAcc) => {
      const trId = trAcc.id;
      const canUseTr = txType === "EXPENSE" && isEligible;

      if (mainSelect.tomselect) {
        if (canUseTr) {
          // L'ajouter s'il manque
          if (!mainSelect.tomselect.options[trId]) {
            mainSelect.tomselect.addOption({ value: trId, text: trAcc.name });
          }
        } else {
          // Le retirer
          if (mainSelect.tomselect.getValue() === trId) {
            const firstValid = Object.keys(mainSelect.tomselect.options).find((val) => val !== trId && val !== "");
            mainSelect.tomselect.setValue(firstValid || "", true);
          }
          mainSelect.tomselect.removeOption(trId);
        }
      } else {
        const nativeOpt = mainSelect.querySelector(`option[value="${trId}"]`);
        if (nativeOpt) {
          nativeOpt.disabled = !canUseTr;
          nativeOpt.style.display = canUseTr ? "" : "none";
          if (!canUseTr && mainSelect.value === trId) mainSelect.value = "";
        }
      }
    });

    if (mainSelect.tomselect) mainSelect.tomselect.refreshOptions(false);

    // 2. Gestion de la ventilation si Swile est sélectionné
    const selectedAccId = mainSelect.value || (mainSelect.tomselect ? mainSelect.tomselect.getValue() : "");
    const selectedTrAcc = getTrAccount(selectedAccId);
    const totalAmount = parseFloat(hiddenTotalAmountInput ? hiddenTotalAmountInput.value : 0) || 0;

    if (txType === "EXPENSE" && selectedTrAcc) {
      // 1. Toujours afficher l'encart TR (montant TR + badge dispo)
      if (splitBreakdown) splitBreakdown.classList.remove("hidden");

      const trRemaining = selectedTrAcc.remaining;
      if (trMaxBadge) trMaxBadge.textContent = `Dispo: ${trRemaining.toFixed(2).replace(".", ",")} €`;

      // 2. Initialisation intelligente du montant TR imputé
      if (trAmountInput && !trAmountInput.dataset.userEdited) {
        const suggestedAmount = Math.max(0, Math.min(totalAmount, trRemaining));
        trAmountInput.value = suggestedAmount.toFixed(2);
      }

      // 3. Calculs des restes
      const currentTrAmount = Math.max(0, parseFloat(trAmountInput ? trAmountInput.value : 0) || 0);
      const remainingForFallback = Math.max(0, totalAmount - currentTrAmount);

      const remDisplay = document.getElementById("tr-split-remaining-display");
      if (remDisplay) remDisplay.textContent = remainingForFallback.toFixed(2).replace(".", ",") + " €";

      // 4. Afficher le compte relais uniquement si dépassement OU modification manuelle du montant TR
      const isExceeding = totalAmount > trRemaining;
      const isUserEdited = trAmountInput && trAmountInput.dataset.userEdited === "true";
      const showFallback = isExceeding || isUserEdited;

      if (trFallbackWrapper) {
        trFallbackWrapper.classList.toggle("hidden", !showFallback);
      }

      // 5. Bascule du compte principal soumis au backend uniquement s'il y a un reste à prélever
      if (showFallback && remainingForFallback > 0) {
        mainSelect.name = "ui_main_account";
        if (fallbackSelect) fallbackSelect.name = "expense_account";

        // Sélection par défaut du relais
        if (fallbackSelect) {
          const fallbackVal = fallbackSelect.value;
          if (!fallbackVal || fallbackVal === selectedTrAcc.id) {
            const defaultFallbackId = selectedTrAcc.fallback_id || "";
            if (fallbackSelect.tomselect && defaultFallbackId) {
              fallbackSelect.tomselect.setValue(defaultFallbackId, true);
            } else if (defaultFallbackId) {
              fallbackSelect.value = defaultFallbackId;
            }
          }
        }
      } else {
        mainSelect.name = "expense_account";
        if (fallbackSelect) fallbackSelect.name = "ui_fallback_account";
      }

      if (hiddenTrAccountId) hiddenTrAccountId.value = selectedTrAcc.id;
      if (hiddenTrAmount) hiddenTrAmount.value = currentTrAmount.toFixed(2);
    } else {
      // Compte classique : on masque tout
      if (splitBreakdown) splitBreakdown.classList.add("hidden");
      if (trFallbackWrapper) trFallbackWrapper.classList.add("hidden");

      mainSelect.name = "expense_account";
      if (fallbackSelect) fallbackSelect.name = "ui_fallback_account";

      if (hiddenTrAccountId) hiddenTrAccountId.value = "";
      if (hiddenTrAmount) hiddenTrAmount.value = "0.00";
    }
  };

  // Soumission
  if (formEl) {
    formEl.addEventListener("htmx:beforeRequest", function (e) {
      // 1. Vérification du montant total
      const totalAmountVal = parseFloat(hiddenTotalAmountInput ? hiddenTotalAmountInput.value : 0) || 0;

      // On bloque si le montant est exactement 0 (les négatifs sont acceptés comme remboursements)
      if (totalAmountVal === 0) {
        e.preventDefault(); // Annule la requête HTMX

        if (displayAmountInput) {
          displayAmountInput.focus();
          displayAmountInput.classList.add("border-b-2", "border-action-danger", "text-action-danger");
          setTimeout(
            () => displayAmountInput.classList.remove("border-b-2", "border-action-danger", "text-action-danger"),
            2000,
          );
        }
        return;
      }

      // 2. Exécuter l'ancienne logique de fallback si nécessaire
      const selectedTrAcc = getTrAccount(mainSelect ? mainSelect.value : null);
      const currentTrVal = Math.max(0, parseFloat(trAmountInput ? trAmountInput.value : 0) || 0);
      if (selectedTrAcc && totalAmountVal - currentTrVal > 0 && fallbackSelect) {
        const fallbackValue = fallbackSelect.value;
        if (fallbackValue && fallbackValue !== selectedTrAcc.id) {
          if (mainSelect.tomselect) {
            mainSelect.tomselect.setValue(fallbackValue, true);
          } else {
            mainSelect.value = fallbackValue;
          }
        }
      }
    });
  }

  window.updateTransferAccounts = function () {
    const sourceSelect = document.querySelector('select[name="source_account"]');
    const destSelect = document.querySelector('select[name="destination_account"]');
    if (!sourceSelect || !destSelect) return;

    const sourceVal = sourceSelect.value;
    const destVal = destSelect.value;

    if (destSelect.tomselect) {
      Object.keys(destSelect.tomselect.options).forEach((val) => {
        destSelect.tomselect.options[val].disabled = val !== "" && val === sourceVal;
      });
      destSelect.tomselect.refreshOptions(false);
    }
    if (sourceSelect.tomselect) {
      Object.keys(sourceSelect.tomselect.options).forEach((val) => {
        sourceSelect.tomselect.options[val].disabled = val !== "" && val === destVal;
      });
      sourceSelect.tomselect.refreshOptions(false);
    }
  };

  window.swapTransferAccounts = function (e) {
    if (e && e.preventDefault) e.preventDefault();
    const sourceSelect = document.querySelector('select[name="source_account"]');
    const destSelect = document.querySelector('select[name="destination_account"]');
    if (!sourceSelect || !destSelect) return;

    const tempSourceVal = sourceSelect.value;
    const tempDestVal = destSelect.value;

    if (sourceSelect.tomselect) {
      Object.keys(sourceSelect.tomselect.options).forEach(
        (val) => (sourceSelect.tomselect.options[val].disabled = false),
      );
      sourceSelect.tomselect.setValue(tempDestVal, true);
    }
    if (destSelect.tomselect) {
      Object.keys(destSelect.tomselect.options).forEach((val) => (destSelect.tomselect.options[val].disabled = false));
      destSelect.tomselect.setValue(tempSourceVal, true);
    }
    sourceSelect.dispatchEvent(new Event("change", { bubbles: true }));
  };

  window.toggleTxType = function () {
    const txTypeEl = document.querySelector('input[name="tx_type"]:checked');
    if (!txTypeEl) return;
    const type = txTypeEl.value;

    document.getElementById("block-expense")?.classList.toggle("hidden", type !== "EXPENSE");
    document.getElementById("block-income")?.classList.toggle("hidden", type !== "INCOME");
    document.getElementById("block-transfer")?.classList.toggle("hidden", type !== "TRANSFER");
    if (refundHint) refundHint.classList.toggle("hidden", type !== "EXPENSE");

    const imputationWrapper = document.getElementById("imputation-wrapper");
    if (imputationWrapper) {
      imputationWrapper.style.opacity = type === "TRANSFER" ? "0.3" : "1";
      imputationWrapper.style.pointerEvents = type === "TRANSFER" ? "none" : "auto";
    }

    window.updateTrLogic();
    updateRequiredFields();
  };

  if (categorySelect) {
    categorySelect.addEventListener("change", window.updateTrLogic);
    if (categorySelect.tomselect) categorySelect.tomselect.on("change", window.updateTrLogic);
  }

  document.body.addEventListener("change", function (e) {
    if (
      e.target.name === "expense_account" ||
      e.target.name === "ui_main_account" ||
      e.target.name === "tr_fallback_account" ||
      e.target.name === "ui_fallback_account"
    ) {
      window.updateTrLogic();
    }
  });

  if (trAmountInput) {
    trAmountInput.addEventListener("input", function () {
      this.dataset.userEdited = "true";
      window.updateTrLogic();
    });
  }

  if (displayAmountInput) {
    displayAmountInput.addEventListener("input", () => {
      autoResizeAmount();
      updateRefundHint();
      window.updateTrLogic();
    });
  }

  const sourceSelect = document.querySelector('select[name="source_account"]');
  const destSelect = document.querySelector('select[name="destination_account"]');
  if (sourceSelect) sourceSelect.addEventListener("change", window.updateTransferAccounts);
  if (destSelect) destSelect.addEventListener("change", window.updateTransferAccounts);

  autoResizeAmount();
  window.updateTransferAccounts();

  if (isEditMode && initialTxType) {
    const radioToSelect = document.querySelector(`input[name="tx_type"][value="${initialTxType}"]`);
    if (radioToSelect) radioToSelect.checked = true;
  }

  window.toggleTxType();
  updateRequiredFields();
  updateRefundHint();
}

function toggleAmountSign() {
  const disp = document.getElementById("total_amount_display");
  if (!disp) return;
  disp.value = disp.value.startsWith("-") ? disp.value.slice(1) : "-" + disp.value;
  disp.dispatchEvent(new Event("input"));
}

function updateRefundHint() {
  const disp = document.getElementById("total_amount_display");
  const hintText = document.getElementById("refund-hint-text");
  const hintContainer = document.getElementById("refund-hint");
  if (!disp || !hintText || !hintContainer) return;

  const isNegative = disp.value.trim().startsWith("-");

  if (isNegative) {
    hintText.innerHTML = "Remboursement actif. Clic ou <strong>±</strong> pour repasser en montant positif.";
    hintContainer.className =
      "flex items-center justify-center gap-1.5 text-xs text-action-warning mt-2 transition-colors cursor-pointer hover:opacity-80 select-none font-medium";
  } else {
    hintText.innerHTML = "Clique ici ou sur <strong>±</strong> pour basculer en remboursement (négatif).";
    hintContainer.className =
      "flex items-center justify-center gap-1.5 text-xs text-slate-500 mt-2 transition-colors cursor-pointer hover:text-slate-300 select-none";
  }
}
