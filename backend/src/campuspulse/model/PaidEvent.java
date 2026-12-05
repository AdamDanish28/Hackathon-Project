package campuspulse.model;

import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.InvalidEventDataException;

/**
 * A paid event. Needs a payment reference before the registration
 * is confirmed. Extra field in events.txt: "PAID: 15.00"
 */
public class PaidEvent extends Event {

    private double fee;   // e.g. 15.00

    public PaidEvent(String id, String title, String club, String venue, String category,
                     LocalDate date, LocalTime time, int capacity, LocalDate deadline,
                     String status, String description, double fee) {
        super(id, title, club, venue, category, date, time, capacity, deadline,
                status, description);
        this.fee = fee;
    }

    @Override
    public double getRegistrationPrice() {
        return fee;
    }

    public double getFee() {
        return fee;
    }

    public void setFee(double fee) {
        this.fee = fee;
    }

    @Override
    public String getFeeDisplay() {
        return String.format("RM%.2f", fee);
    }

    /**
     * Paid event rule: a payment reference must be given before
     * the registration is confirmed (BUSINESS_RULES.md rule 8).
     */
    @Override
    public void validateRegistration(Registration r) throws InvalidEventDataException {
        if (r.getPaymentRef() == null || r.getPaymentRef().trim().isEmpty()
                || r.getPaymentRef().equals("-")) {
            throw new InvalidEventDataException(
                    "Payment reference is required for the paid event " + getTitle()
                    + " (" + getFeeDisplay() + ")");
        }
    }

    @Override
    public String getExtraFileField() {
        return "PAID: " + String.format("%.2f", fee);
    }
}
