import { JSMonth, Month, isJSMonth, isMonth, toJSMonth, toMonth } from './month';
import { createLocalDate, createUTCDate, lengthOfMonth } from './util';
import { DayOfWeek } from './day';
import { LocalTime } from './local-time';

/**
 * ISO-String type of local date without a time component.
 */
export type LocalDateString = `${number}-${0 | 1}${number}-${0 | 1 | 2 | 3}${number}`;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/u;

const isPossibleYear = (val: unknown): val is number => typeof val === 'number' && Number.isInteger(val) && val >= 1;
const isPossibleMonth = (val: unknown): val is number => typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 12;
const isPossibleDay = (val: unknown): val is number => typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 31;

export const isValidDate = (date: Date): boolean => !Number.isNaN(date.getTime());

/**
 * Checks whether the given value is a valid date string according to ISO-8601 without a time component.
 *
 * ATTENTION: This function does not validate the date itself, only the format.
 *
 * @param val the value to check
 */
export const isLocalDateString = (val: unknown): val is LocalDateString => {
    if (typeof val === 'string' && dateRegex.test(val)) {
        const [year, month, day] = val.split('-').map(Number);

        if (isPossibleYear(year) && isPossibleMonth(month) && isPossibleDay(day)) {
            return createUTCDate(year, month - 1, day).toISOString().split('T')[0] === val;
        }
    }

    return false;
};

const validateLocalDate = (date: LocalDate, year: number, month: JSMonth, day: number) => {
    if (!date.valid) {
        throw new Error('Could not parse date, invalid date');
    }

    if (date.getFullYear() !== year) {
        throw new Error('Could not parse date, year mismatch');
    }

    if (date.getMonth() !== month) {
        throw new Error('Could not parse date, month mismatch');
    }

    if (date.getDate() !== day) {
        throw new Error('Could not parse date, day of month mismatch');
    }
};

type DateFormatOptions = Pick<Intl.DateTimeFormatOptions, 'localeMatcher' | 'weekday' | 'era' | 'year' | 'month' | 'day' | 'formatMatcher'>;

/**
 * Checks whether the given components describe an existing calendar date without any overflow
 * (e.g. February 31st is rejected).
 *
 * @param year the year
 * @param month the month as {@link JSMonth}
 * @param day the day of month
 * @returns true if the date exists, otherwise false
 */
const isExistingDate = (year: number, month: number, day: number): boolean => {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !isJSMonth(month) || !Number.isInteger(day)) {
        return false;
    }

    const date = createUTCDate(year, month, day);

    return isValidDate(date) &&
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month &&
        date.getUTCDate() === day;
};

/**
 * Represents a local date without a time component. This class provides methods
 * to manipulate and inspect date values, similar to the `java.time.LocalDate` class.
 * The internal representation uses the JavaScript `Date` object for calculations.
 * This class is immutable. Every method call returns a new instance.
 *
 * This class can be instantiated with various input types, including ISO strings,
 * specific year, month, and day values, existing `Date` objects, or another `LocalDate` instance.
 *
 * Note: Months follow the JavaScript standard and are zero-based (0 = January).
 *
 * @author Timo Taubmann
 */
export class LocalDate {
    private readonly _year: number;
    private readonly _month: Month | number;
    private readonly _dateOfMonth: number;

    /**
     * Creates a new date. The call goes through various constructor overloads.
     *
     * If you are using parameters that are causing an overflow, this constructor will resolve the overflow.
     * If you don't want to resolve the overflow and want a validation of your input, consider using {@link LocalDate.of} instead.
     *
     * 1. Create a date based on an ISO string:
     *    Use the constructor with a string as the argument.
     *    ```ts
     *    // Creates a date for January 1st, 2023
     *    const date = new LocalDate('2023-01-01');
     *    ```
     *
     * 2. Create a date based on three numbers:
     *    Use the constructor with three numbers.
     *    Note that the month follows the JS standard starting at 0 (January).
     *    Alternatively, the {@link JSMonth} enum can be used here.
     *    ```ts
     *    // Creates a date for January 1st, 2023
     *    const date = new LocalDate(2023, 0, 1);
     *    const alternative = new LocalDate(2023, JSMonth.JANUARY, 1);
     *    ```
     *
     * 3. Create a date based on a JS {@link Date}:
     *    Use the constructor with a JS {@link Date}.
     *    ```ts
     *    // Creates a date
     *    const date = new Date(...);
     *    const localdate = new LocalDate(date);
     *    ```
     *
     * 4. Create a date based on a UNIX timestamp:
     *    Use the constructor with only one parameter.
     *    ```ts
     *    const date = new LocalDate(1672531200);
     *    ```
     *
     * 5. As a copy constructor:
     *    ```ts
     *    const date = new LocalDate(2023, JSMonth.FEBURARY, 1);
     *    const copy = new LocalDate(date);
     *    ```
     *
     * 6. Today's date:
     *    The constructor can be called without parameters.
     *    ```ts
     *    const today = new LocalDate();
     *    ```
     *
     * @param arg Either:
     *              1. a date as a string in YYYY-MM-DD format
     *              2. a year number
     *              3. a {@link Date} object
     *              4. a UNIX timestamp as a number
     *              5. a date as a {@link LocalDate} object
     * @param month If option 2 is selected, the month as a {@link JSMonth} enum
     * @param day If option 2 is selected, the day as a number
     */
    public constructor(arg?: string | Date | LocalDate | number, month?: JSMonth, day?: number) {
        if (typeof arg === 'string') {
            const [date] = arg.split('T');
            if (date) {
                const [yyyy, mm, dd] = date.split('-').map(Number);

                this._year = isPossibleYear(yyyy) ? yyyy : Number.NaN;
                this._month = isPossibleMonth(mm) && isMonth(mm) ? toJSMonth(mm) : Number.NaN;
                this._dateOfMonth = isPossibleDay(dd) ? dd : Number.NaN;

                // Strings are not resolved on overflow: a non-existing date (e.g. 2023-02-31) is invalid
                if (!isExistingDate(this._year, this._month, this._dateOfMonth)) {
                    this._year = Number.NaN;
                    this._month = Number.NaN;
                    this._dateOfMonth = Number.NaN;
                }
            } else {
                this._year = Number.NaN;
                this._month = Number.NaN;
                this._dateOfMonth = Number.NaN;
            }
        } else if (arg instanceof LocalDate) {
            this._year = arg.getFullYear();
            this._month = arg.getMonth();
            this._dateOfMonth = arg.getDate();
        } else if (typeof arg === 'number') {
            if (typeof month === 'number' && typeof day === 'number') {
                const date = createLocalDate(arg, month, day);

                this._year = date.getFullYear();
                this._month = date.getMonth();
                this._dateOfMonth = date.getDate();
            } else {
                const date = new Date(arg);

                this._year = date.getFullYear();
                this._month = date.getMonth();
                this._dateOfMonth = date.getDate();
            }
        } else {
            const date = arg instanceof Date ? arg : new Date();

            this._year = date.getFullYear();
            this._month = date.getMonth();
            this._dateOfMonth = date.getDate();
        }
    }

    /**
     * Creates a LocalDate instance of today based on your local time.
     * This function is an alternative to the constructor that allows for easier creation of LocalDate instances.
     *
     * @returns a LocalDate instance representing the current date and time
     */
    public static now(): LocalDate {
        return new LocalDate();
    }

    /**
     * Creates a LocalDate instance from an ISO-8061 string representation.
     * This function is an alternative to the constructor that allows for easier creation of LocalDate instances.
     *
     * @param val the string representation of a date
     *
     * @returns a LocalDate instance based on the provided ISO-8061 string
     */
    public static parse(val: LocalDateString): LocalDate {
        const [yyyy, mm, dd] = val.split('-').map(Number);
        if (!yyyy || !mm || !dd) {
            throw new Error('Could not parse date, invalid date-string');
        }

        return LocalDate.of(yyyy, mm, dd);
    }

    /**
     * Creates a LocalDate instance from the specified year, month, and day of the month.
     * Throws an error if the provided year, month, or day of the month is invalid.
     *
     * @param year the year
     * @param month the month
     * @param date the day of month
     * @returns a LocalDate instance based on the provided year, month, and day of month
     */
    public static of(year: number, month: Month, date: number): LocalDate {
        const d = new LocalDate(year, toJSMonth(month), date);
        validateLocalDate(d, year, toJSMonth(month), date);

        return d;
    }

    /**
     * Checks whether this date is before the other date.
     * Returns false if either this date or the other date is invalid.
     *
     * @param other the other date
     * @returns true if this date is before the other date, false otherwise
     */
    public isBefore(other: LocalDate | Date): boolean {
        const dateValid = other instanceof LocalDate ? other.valid : isValidDate(other);

        if (this.valid && dateValid) {
            if (this._year < other.getFullYear()) {
                return true;
            }

            if (this._year === other.getFullYear()) {
                const otherMonth = other.getMonth();

                if (isJSMonth(otherMonth)) {
                    if (this._month < otherMonth) {
                        return true;
                    }

                    if (this._month === otherMonth) {
                        return this._dateOfMonth < other.getDate();
                    }
                }
            }
        }

        return false;
    }

    /**
     * Checks whether this date is on the same date as the other date.
     * Returns false if either this date or the other date is invalid.
     *
     * @param other the other date
     * @returns true if this date is on the same date as the other date, false otherwise
     */
    public isEqual(other: LocalDate | Date): boolean {
        const dateValid = other instanceof LocalDate ? other.valid : isValidDate(other);
        const otherMonth = other.getMonth();

        return this.valid && dateValid &&
            this.getFullYear() === other.getFullYear() &&
            isJSMonth(otherMonth) && this._month === otherMonth &&
            this._dateOfMonth === other.getDate();
    }

    /**
     * Checks whether this date is after the other date.
     * Returns false if either this date or the other date is invalid.
     *
     * @param other the other date
     * @returns true if this date is after the other date, false otherwise
     */
    public isAfter(other: LocalDate | Date): boolean {
        const dateValid = other instanceof LocalDate ? other.valid : isValidDate(other);

        if (dateValid && this.valid) {
            if (this._year > other.getFullYear()) {
                return true;
            }

            if (this._year === other.getFullYear()) {
                const otherMonth = other.getMonth();

                if (isJSMonth(otherMonth)) {
                    if (this._month > otherMonth) {
                        return true;
                    }

                    if (this._month === otherMonth) {
                        return this._dateOfMonth > other.getDate();
                    }
                }
            }
        }

        return false;
    }

    /**
     * Checks whether this date is valid.
     *
     * @returns true if the date is valid, otherwise false
     */
    public get valid(): boolean {
        return isExistingDate(this._year, this._month, this._dateOfMonth);
    }

    /**
     * Returns the day of the month.
     * Returns Number.NaN if the date is invalid.
     *
     * It uses the old JS date. For more precise results, use the {@link dateOfMonth} accessor.
     *
     * @returns The day of the month
     */
    public getDate(): number {
        return this._dateOfMonth;
    }

    /**
     * Safe accessor to return the day of the month.
     * Returns Number.NaN if the date is invalid.
     *
     * @returns The day of the month
     */
    public get dateOfMonth(): number {
        return this._dateOfMonth;
    }

    /**
     * Returns the day of the week.
     * Returns Number.NaN if the date is invalid.
     *
     * @returns The day of the week
     */
    public getDay(): DayOfWeek {
        return this.atStartOfDay().getDay();
    }

    /**
     * Returns the year.
     * Returns Number.NaN if the date is invalid.
     *
     * @returns The year
     */
    public getFullYear(): number {
        return this._year;
    }

    /**
     * Save accessor to return the year.
     * Returns Number.NaN if the date is invalid.
     *
     * It uses the old JS date. For more precise results, use the {@link year} accessor.
     *
     * @returns The year
     */
    public get year(): number {
        return this._year;
    }

    /**
     * Returns the month. January is encoded as 0 and December as 11.
     * Returns Number.NaN if the date is invalid.
     *
     * It uses the old JS date. For more precise results, use the {@link month} accessor.
     *
     * @returns The month
     */
    public getMonth(): JSMonth {
        return this._month;
    }

    /**
     * Save accessor to return the month. January is encoded as 1 and December as 12.
     * Returns Number.NaN if the date is invalid.
     **
     * @returns The month
     */
    public get month(): Month {
        return toMonth(this._month);
    }

    /**
     * Returns the ISO date string.
     * Throws an error if the date is invalid.
     *
     * @returns The ISO date string
     */
    public toISOString(): LocalDateString {
        let isoDatetimeString: string | undefined;

        try {
            [isoDatetimeString] = createUTCDate(this._year, this._month, this._dateOfMonth).toISOString().split('T');
        } catch (e) {
            throw new Error('Invalid Date', { cause: e });
        }

        if (!isLocalDateString(isoDatetimeString)) {
            throw new Error('Invalid Date');
        }

        return isoDatetimeString;
    }

    /**
     * Returns the locale date string.
     * Returns 'Invalid Date' if the date is invalid.
     *
     * @param countryCode the locale/country code
     * @param options the formatting options
     * @returns The locale date string or 'Invalid Date'
     */
    public toLocaleString(countryCode?: Intl.LocalesArgument, options?: DateFormatOptions): string {
        return this.atStartOfDay().toLocaleDateString(countryCode, {
            day: options?.day,
            era: options?.era,
            formatMatcher: options?.formatMatcher,
            localeMatcher: options?.localeMatcher,
            month: options?.month,
            weekday: options?.weekday,
            year: options?.year
        });
    }

    /**
     * Converts the date to a date string.
     * Returns 'Invalid Date' if the date is invalid.
     *
     * @returns The date string or 'Invalid Date'
     */
    public toString(): string {
        if (!this.valid) {
            return 'Invalid Date';
        }

        const date = this.atStartOfDay();
        return date.toString().slice(0, 10);
    }

    /**
     * Converts the date to a JS Date at midnight.
     * Returns an invalid JS Date if the date is invalid.
     *
     * The Date uses the same timezone as set in the browser.
     * The timezone offset is taken into account here.
     *
     * @returns The date at midnight
     */
    public atStartOfDay(): Date {
        if (!this.valid) {
            return new Date(Number.NaN);
        }

        return createLocalDate(this._year, this._month, this._dateOfMonth);
    }

    /**
     * Converts the date to a JS Date at the specified time.
     * Returns an invalid JS Date if the date is invalid.
     *
     * @param time the specified time
     * @returns The date at the specified time of your timezone
     */
    public atTime(time: LocalTime): Date;

    /**
     * Converts the date to a JS Date with the specified time.
     * Returns an invalid JS Date if the date is invalid.
     *
     * @param hour the hour in 24h format
     * @param minute the minute, standard 0
     * @param second the second, standard 0
     * @param ms the millisecond, standard 0
     * @returns The date at the specified time of your timezone
     */
    public atTime(hour: number | LocalTime, minute?: number, second?: number, ms?: number): Date;

    /**
     * Converts the date to a JS Date with the specified time.
     * Returns an invalid JS Date if the date is invalid.
     *
     * @param hour the hour in 24h format or time
     * @param minute the minute
     * @param second the second
     * @param ms the millisecond
     * @returns The date at the specified time of your timezone
     */
    public atTime(hour: number | LocalTime, minute = 0, second = 0, ms = 0): Date {
        if (!this.valid) {
            return new Date(Number.NaN);
        }

        if (hour instanceof LocalTime) {
            return createLocalDate(this._year, this._month, this._dateOfMonth, hour.getHours(), hour.getMinutes(), hour.getSeconds(), hour.getMilliseconds());
        }

        return createLocalDate(this._year, this._month, this._dateOfMonth, hour, minute, second, ms);
    }

    /**
     * Creates a date in the given year and month, keeping the day of month of this date.
     * Month overflows are resolved into the year (e.g. month 12 => January of the next year).
     * If the day of month does not exist in the target month, it is clamped to the last day of that month
     * (e.g. January 31st + 1 month => February 28th), like `java.time.LocalDate` does.
     *
     * @param year the target year
     * @param month the target month as {@link JSMonth}, may overflow
     * @returns an instance of the new date
     */
    private atYearMonth(year: number, month: number): LocalDate {
        const totalMonths = (Math.trunc(year) * 12) + Math.trunc(month);
        const targetYear = Math.floor(totalMonths / 12);
        const targetMonth = totalMonths - (targetYear * 12);
        const day = Math.min(this._dateOfMonth, lengthOfMonth(targetYear, targetMonth));

        return new LocalDate(targetYear, targetMonth, day);
    }

    /**
     * Creates a copy of this instance and adds the given years.
     * If the day does not exist in the target year (February 29th), the last day of February is used.
     *
     * @param years the years to add
     * @returns an instance of the new date
     */
    public plusYears(years: number): LocalDate {
        return this.atYearMonth(this._year + Math.trunc(years), this._month);
    }

    /**
     * Creates a copy of this instance and subtracts the given years.
     * If the day does not exist in the target year (February 29th), the last day of February is used.
     *
     * @param years the years to subtract
     * @returns an instance of the new date
     */
    public minusYears(years: number): LocalDate {
        return this.atYearMonth(this._year - Math.trunc(years), this._month);
    }

    /**
     * Creates a copy of this instance and sets the year to the given year.
     * If the day does not exist in the target year (February 29th), the last day of February is used.
     *
     * @param year the year to set
     * @returns an instance of the new date
     */
    public withYear(year: number): LocalDate {
        return this.atYearMonth(year, this._month);
    }

    /**
     * Creates a copy of this instance and subtracts the given months.
     * If the day does not exist in the target month, the last day of that month is used
     * (e.g. March 31st - 1 month => February 28th).
     *
     * @param months the months to subtract
     * @returns an instance of the new date
     */
    public minusMonths(months: number): LocalDate {
        return this.atYearMonth(this._year, this._month - Math.trunc(months));
    }

    /**
     * Creates a copy of this instance and adds the given months.
     * If the day does not exist in the target month, the last day of that month is used
     * (e.g. January 31st + 1 month => February 28th).
     *
     * @param months the months to add
     * @returns an instance of the new date
     */
    public plusMonths(months: number): LocalDate {
        return this.atYearMonth(this._year, this._month + Math.trunc(months));
    }

    /**
     * Creates a copy of this instance and sets the month to the given month.
     * If the day does not exist in the target month, the last day of that month is used.
     * Throws an error if no valid month was provided.
     *
     * @param month the month to set the date to
     * @returns an instance of the new date
     */
    public withMonth(month: Month): LocalDate {
        if (!isMonth(month)) {
            throw new Error('Invalid month');
        }

        return this.atYearMonth(this._year, toJSMonth(month));
    }

    /**
     * Creates a copy of this instance and adds the given days.
     *
     * @param days the days to add
     * @returns an instance of the new date
     */
    public plusDays(days: number): LocalDate {
        return new LocalDate(this._year, this._month, this._dateOfMonth + days);
    }

    /**
     * Creates a copy of this instance and subtracts the given days.
     *
     * @param days the days to subtract
     * @returns an instance of the new date
     */
    public minusDays(days: number): LocalDate {
        return new LocalDate(this._year, this._month, this._dateOfMonth - days);
    }

    /**
     * Creates a copy of this instance and sets the day to the given day.
     * Throws an error if no valid day was provided.
     *
     * @param day the day to set the date to
     * @returns an instance of the new date
     */
    public withDayOfMonth(day: number): LocalDate {
        if (day < 1 || day > lengthOfMonth(this._year, this._month)) {
            throw new Error('Invalid day');
        }

        return new LocalDate(this._year, this._month, day);
    }
}
