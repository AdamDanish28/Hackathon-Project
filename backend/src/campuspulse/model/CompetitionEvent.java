package campuspulse.model;

import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.InvalidEventDataException;

/**
 * A competition event. Needs a team name and a team size within
 * the allowed range at registration. Extra field in events.txt:
 * "COMP: 2;4;RM500" (min;max;prize)
 */
public class CompetitionEvent extends Event {

    private int teamMin;     // minimum team size, e.g. 2
    private int teamMax;     // maximum team size, e.g. 4
    private double teamFee;
    private String prize;    // e.g. "RM500"

    public CompetitionEvent(String id, String title, String club, String venue,
                            String category, LocalDate date, LocalTime time, int capacity,
                            LocalDate deadline, String status, String description,
                            int teamMin, int teamMax, String prize) {
        super(id, title, club, venue, category, date, time, capacity, deadline,
                status, description);
        this.teamMin = teamMin;
        this.teamMax = teamMax;
        this.prize = prize;
    }

    @Override
    public double getRegistrationPrice() {
        return teamFee;
    }

    public void setTeamFee(double fee) throws InvalidEventDataException {
        if (!Double.isFinite(fee) || fee < 0 || fee > 100000) {
            throw new InvalidEventDataException("Competition fee must be between RM0 and RM100,000");
        }
        teamFee = fee;
    }

    public int getTeamMin() {
        return teamMin;
    }

    public void setTeamMin(int teamMin) {
        this.teamMin = teamMin;
    }

    public int getTeamMax() {
        return teamMax;
    }

    public void setTeamMax(int teamMax) {
        this.teamMax = teamMax;
    }

    public String getPrize() {
        return prize;
    }

    public void setPrize(String prize) {
        this.prize = prize;
    }

    /**
     * Competition rules: team name required, team size within
     * [teamMin, teamMax] (BUSINESS_RULES.md rule 9).
     */
    @Override
    public void validateRegistration(Registration r) throws InvalidEventDataException {
        if (r.getTeamName() == null || r.getTeamName().trim().isEmpty()
                || r.getTeamName().equals("-")) {
            throw new InvalidEventDataException(
                    "A team name is required for the competition " + getTitle());
        }
        if (r.getTeamSize() < teamMin || r.getTeamSize() > teamMax) {
            throw new InvalidEventDataException(
                    "Team size for " + getTitle() + " must be between "
                    + teamMin + " and " + teamMax + " (you gave " + r.getTeamSize() + ")");
        }
    }

    @Override
    public String getFeeDisplay() {
        return "Competition - prize " + prize;
    }

    @Override
    public String getExtraFileField() {
        return "COMP: " + teamMin + ";" + teamMax + ";" + prize;
    }
}
