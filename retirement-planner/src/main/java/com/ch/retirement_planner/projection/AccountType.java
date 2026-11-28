package com.ch.retirement_planner.projection;

public enum AccountType {
    TRADITIONAL_401K(true, true), ROTH_401K(true, false),
    TRADITIONAL_IRA(false, true), ROTH_IRA(false, false), BROKERAGE(false, false);

    private final boolean workplace;
    private final boolean traditional;

    AccountType(boolean workplace, boolean traditional) {
        this.workplace = workplace;
        this.traditional = traditional;
    }

    public boolean isWorkplace() { return workplace; }
    public boolean isTraditional() { return traditional; }
    public boolean isRoth() { return this == ROTH_401K || this == ROTH_IRA; }
}
