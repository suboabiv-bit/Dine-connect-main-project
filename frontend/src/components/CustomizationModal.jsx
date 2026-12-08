import { useEffect, useState } from "react";
import { API_BASE_URL, apiFetch as fetch } from "../config/api";
import "./SecondPage/secondpage.css";

const formatPrice = (value) => `Rs. ${Number(value || 0).toLocaleString("en-US")}`;

function CustomizationModal({ item, onClose, onSubmit }) {
  const [customization, setCustomization] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;

    const loadOptions = async () => {
      setLoading(true);
      setCustomization(null);
      setError("");

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/items/${encodeURIComponent(item.customizationId)}/customization-options`
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to load customization options.");
        }

        if (!active) return;

        const initial = {};
        result.options.options.forEach((option) => {
          if (option.type === "multi") {
            initial[option.id] = option.defaultValue || [];
          } else if (option.type === "quantity") {
            initial[option.id] = option.defaultValue || option.minimum || 1;
          } else if (option.type === "single") {
            initial[option.id] =
              option.defaultValue || option.choices?.[0]?.id || "";
          } else {
            initial[option.id] = option.defaultValue || "";
          }
        });

        setCustomization(result.options);
        setSelectedOptions(initial);
      } catch (loadError) {
        console.error("Unable to load customization options:", loadError);
        if (active) {
          setError(
            `Could not load options. Please try again. ${loadError.message || "Unable to load customization options."}`
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadOptions();

    return () => {
      active = false;
    };
  }, [item.customizationId, retryCount]);

  const isVegetarian = selectedOptions.vegetarian === "yes";

  const updateOption = (optionId, value) => {
    setError("");
    setSelectedOptions((current) => {
      const next = { ...current, [optionId]: value };

      if (optionId === "vegetarian" && value === "yes") {
        customization.options.forEach((option) => {
          if (option.type === "single") {
            const selected = option.choices?.find(
              (choice) => choice.id === next[option.id]
            );
            if (selected?.vegetarian === false) {
              next[option.id] =
                option.choices.find(
                  (choice) =>
                    choice.vegetarian === true &&
                    choice.available !== false
                )?.id || "";
            }
          } else if (option.type === "multi") {
            next[option.id] = (next[option.id] || []).filter(
              (id) => !option.choices.find(
                (choice) => choice.id === id && choice.vegetarian === false
              )
            );
          }
        });
      }

      return next;
    });
  };

  const toggleMulti = (option, choiceId) => {
    const current = selectedOptions[option.id] || [];
    updateOption(
      option.id,
      current.includes(choiceId)
        ? current.filter((value) => value !== choiceId)
        : [...current, choiceId]
    );
  };

  const selectionPrice = customization?.options.reduce((total, option) => {
    if (option.type === "single") {
      const choice = option.choices?.find(
        (itemChoice) => itemChoice.id === selectedOptions[option.id]
      );
      return total + (choice?.price || 0) + (choice ? option.price || 0 : 0);
    }

    if (option.type === "multi") {
      const selected = selectedOptions[option.id] || [];
      const selectedChoices = option.choices?.filter((itemChoice) =>
        selected.includes(itemChoice.id)
      ) || [];
      return total +
        selectedChoices.reduce((sum, itemChoice) => sum + (itemChoice.price || 0), 0) +
        (selectedChoices.length ? option.price || 0 : 0);
    }

    return total;
  }, 0) || 0;
  const quantityOption = customization?.options.find(
    (option) => option.type === "quantity"
  );
  const quantity = quantityOption
    ? Number(selectedOptions[quantityOption.id] || quantityOption.minimum || 1)
    : 1;
  const liveTotal = customization
    ? Math.max(0, customization.basePrice + selectionPrice) * quantity
    : 0;

  const submit = async () => {
    setError("");
    setSubmitting(true);

    try {
      const optionSelections = customization.options
        .filter((option) => selectedOptions[option.id] !== undefined)
        .map((option) => {
          const value = selectedOptions[option.id];
          const choices = option.type === "multi"
            ? option.choices?.filter((choice) => value.includes(choice.id)) || []
            : option.type === "single"
              ? option.choices?.filter((choice) => choice.id === value) || []
              : [];

          return {
            optionId: option.id,
            label: option.label,
            type: option.type,
            value,
            values: choices.map(({ id, label, price }) => ({
              id,
              label,
              price: Number(price || 0),
            })),
            price: choices.reduce(
              (total, choice) => total + Number(choice.price || 0),
              choices.length ? Number(option.price || 0) : 0
            ),
          };
        });
      const quantity = quantityOption
        ? Number(selectedOptions[quantityOption.id] || quantityOption.minimum || 1)
        : 1;
      const itemPrice = Math.max(0, customization.basePrice + selectionPrice);
      const itemId = `${item.customizationId}:${JSON.stringify(selectedOptions)}`;

      await onSubmit({
        id: itemId,
        menuItemId: item.customizationId,
        name: customization.name || item.name,
        price: itemPrice,
        qty: quantity,
        customizations: optionSelections,
        specialInstructions: String(selectedOptions.specialInstructions || "").trim(),
      });
      onClose();
    } catch (submitError) {
      setError(submitError.message || "Unable to add this customized item.");
    } finally {
      setSubmitting(false);
    }
  };

  const choiceDisabled = (choice) =>
    choice.available === false ||
    (isVegetarian && choice.vegetarian === false);

  return (
    <div
      className="cz-back"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className="cz-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customization-title"
      >
        <div className="cz-head">
          <h3 id="customization-title">Customize {item.name}</h3>
          <button className="cz-close" type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {loading && <p role="status">Loading options...</p>}
        {error && (
          <div role="alert">
            <p>{error}</p>
            <button
              className="sp-btn-light"
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Retry
            </button>
          </div>
        )}
        {customization && customization.options
          .filter((option) => option.available !== false)
          .map((option) => (
            <div className="cz-section" key={option.id}>
              <h4>{option.label}{option.required ? " *" : ""}</h4>

              {option.type === "single" && (
                <div className={option.id === "portionSize" ? "cz-portion-options" : "cz-options"}>
                  {option.choices.filter((choice) => choice.available !== false).map((choice) => (
                    option.id === "portionSize" ? (
                      <button
                        key={choice.id}
                        type="button"
                        className={`cz-portion-option${selectedOptions[option.id] === choice.id ? " is-selected" : ""}`}
                        aria-pressed={selectedOptions[option.id] === choice.id}
                        disabled={choiceDisabled(choice)}
                        onClick={() => updateOption(option.id, choice.id)}
                      >
                        <strong>{choice.label}</strong>
                        <small>
                          {choice.price === 0
                            ? "Standard"
                            : `${choice.price > 0 ? "+" : "-"}${formatPrice(Math.abs(choice.price))}`}
                        </small>
                      </button>
                    ) : (
                      <label key={choice.id}>
                        <input
                          type="radio"
                          name={`custom-${item.customizationId}-${option.id}`}
                          checked={selectedOptions[option.id] === choice.id}
                          disabled={choiceDisabled(choice)}
                          onChange={() => updateOption(option.id, choice.id)}
                        />
                        {choice.label}
                        {choice.price !== 0 && <em>{choice.price > 0 ? "+" : "-"}{formatPrice(Math.abs(choice.price))}</em>}
                      </label>
                    )
                  ))}
                </div>
              )}

              {option.type === "multi" && (
                <div className="cz-options">
                  {option.choices.filter((choice) => choice.available !== false).map((choice) => (
                    <label key={choice.id}>
                      <input
                        type="checkbox"
                        checked={(selectedOptions[option.id] || []).includes(choice.id)}
                        disabled={choiceDisabled(choice)}
                        onChange={() => toggleMulti(option, choice.id)}
                      />
                      {choice.label}
                      {choice.price !== 0 && <em>{choice.price > 0 ? "+" : "-"}{formatPrice(Math.abs(choice.price))}</em>}
                    </label>
                  ))}
                </div>
              )}

              {option.type === "quantity" && (
                <div className="cz-quantity">
                  <button
                    type="button"
                    disabled={quantity <= (option.minimum || 1)}
                    onClick={() => updateOption(option.id, Math.max(option.minimum || 1, quantity - 1))}
                  >
                    −
                  </button>
                  <strong>{quantity}</strong>
                  <button
                    type="button"
                    disabled={quantity >= (option.maximum || 50)}
                    onClick={() => updateOption(option.id, Math.min(option.maximum || 50, quantity + 1))}
                  >
                    +
                  </button>
                </div>
              )}

              {option.type === "text" && (
                <textarea
                  placeholder={option.label}
                  maxLength={option.maxLength || 300}
                  value={selectedOptions[option.id] || ""}
                  onChange={(event) => updateOption(option.id, event.target.value)}
                />
              )}
            </div>
          ))}

        <div className="cz-footer">
          <div className="cz-total">
            <small>Total</small>
            <strong>{formatPrice(liveTotal)}</strong>
          </div>
          <div className="cz-actions">
            <button className="sp-btn-light" type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="sp-btn"
              type="button"
              disabled={loading || submitting || !customization || Boolean(error)}
              onClick={submit}
            >
              {submitting ? "Adding..." : "Add to Order"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default CustomizationModal;
