require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until, Key } = require("selenium-webdriver");
const assert = require("assert");

// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

const BASE_URL = (process.env.BASE_URL || "").replace(/\/+$/, "");

const STUDENT_ID = process.env.REG_STUDENT_ID;
const STUDENT_PASSWORD = process.env.REG_STUDENT_PASSWORD;

const WAIT = 30000;

let driver;

// ==========================================
// LOCATORS
// ==========================================

const SOURCE = By.css(
    'input[placeholder="Enter pickup location"]'
);

const DESTINATION = By.css(
    'input[placeholder="Enter destination"]'
);

const DATE = By.css('main form input[type="date"]');

const SEATS = By.xpath(
    "//label[normalize-space()='Minimum Seats']/following-sibling::select"
);

const VEHICLE = By.xpath(
    "//label[normalize-space()='Vehicle Type']/following-sibling::select"
);

const SEARCH_BUTTON = By.css(
    'main form button[type="submit"]'
);

const CLEAR_BUTTON = By.xpath(
    "//form//button[normalize-space()='Clear Filters']"
);

const RESULT_LINKS = By.css(
    'main a[href^="/ride/"]'
);

const RESULTS_SECTION = By.xpath(
    "//main/section[.//h2[normalize-space()='Available Rides']]"
);

const NO_RESULTS = By.xpath(
    "//h3[normalize-space()='No rides found matching your search.']"
);

const SEARCH_ERROR = By.xpath(
    "//h3[normalize-space()='Something went wrong']"
);

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function textLocator(text) {
    return By.xpath(
        `//*[normalize-space(.)='${text}']`
    );
}

async function visible(locator) {

    const element = await driver.wait(
        until.elementLocated(locator),
        WAIT
    );

    await driver.wait(
        until.elementIsVisible(element),
        WAIT
    );

    return element;
}

async function verifyText(text) {

    const element = await visible(textLocator(text));

    assert.ok(await element.isDisplayed());

    console.log(`Verified: ${text}`);
}

async function scroll(element) {

    await driver.executeScript(
        "arguments[0].scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});",
        element
    );

    await driver.sleep(400);
}

async function click(locator) {

    const element = await visible(locator);

    await driver.wait(
        until.elementIsEnabled(element),
        WAIT
    );

    await scroll(element);

    await element.click();
}

async function fill(locator, value) {

    const element = await visible(locator);

    await scroll(element);

    await element.sendKeys(
        Key.chord(Key.CONTROL, "a"),
        Key.BACK_SPACE
    );

    if (value !== "") {
        await element.sendKeys(value);
    }

    assert.strictEqual(
        await element.getAttribute("value"),
        value
    );
}

async function getValue(locator) {

    const element = await visible(locator);

    return await element.getAttribute("value");
}

async function selectOption(locator, value) {

    const element = await visible(locator);

    await scroll(element);

    const option = await element.findElement(
        By.css(`option[value="${value}"]`)
    );

    await option.click();

    assert.strictEqual(
        await element.getAttribute("value"),
        value
    );
}

async function getOptions(locator) {

    const element = await visible(locator);

    const options = await element.findElements(
        By.tagName("option")
    );

    const values = [];

    for (const option of options) {
        values.push(
            await option.getAttribute("value")
        );
    }

    return values;
}

async function validity(locator) {

    const element = await visible(locator);

    return await driver.executeScript(
        `return {
            valid: arguments[0].validity.valid,
            valueMissing: arguments[0].validity.valueMissing,
            rangeUnderflow: arguments[0].validity.rangeUnderflow
        };`,
        element
    );
}

async function localDate(offset = 0) {

    return await driver.executeScript(
        `
        const date = new Date();

        date.setDate(
            date.getDate() + arguments[0]
        );

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");
        `,
        offset
    );
}

async function setDate(value) {

    const element = await visible(DATE);

    await scroll(element);

    await driver.executeScript(
        `
        const setter = Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value"
        ).set;

        setter.call(arguments[0], arguments[1]);

        arguments[0].dispatchEvent(
            new Event("input", { bubbles: true })
        );

        arguments[0].dispatchEvent(
            new Event("change", { bubbles: true })
        );
        `,
        element,
        value
    );

    assert.strictEqual(
        await element.getAttribute("value"),
        value
    );
}

async function verifyPath(expectedPath) {

    await driver.wait(
        async () => {

            const currentURL =
                await driver.getCurrentUrl();

            return new URL(currentURL).pathname
                === expectedPath;
        },
        WAIT
    );
}

// ==========================================
// LOGIN
// ==========================================

async function login() {

    await driver.get(`${BASE_URL}/login`);

    await fill(
        By.id("institutionalId"),
        STUDENT_ID
    );

    await fill(
        By.id("password"),
        STUDENT_PASSWORD
    );

    await click(
        By.css('form button[type="submit"]')
    );

    await verifyPath("/student-dashboard");

    console.log("Student login successful");
}

// ==========================================
// OPEN FIND RIDES
// ==========================================

async function openFindRides() {

    await driver.get(`${BASE_URL}/find-rides`);

    await verifyText("Find Your Ride");

    await verifyText("Search for available rides");

    await verifyText("Available Rides");

    await visible(SOURCE);
    await visible(DESTINATION);
    await visible(DATE);
    await visible(SEATS);
    await visible(VEHICLE);

    console.log("Find Rides page opened");
}

// ==========================================
// VERIFY DEFAULT FILTER VALUES
// ==========================================

async function verifyDefaultFilters() {

    assert.strictEqual(
        await getValue(SOURCE),
        ""
    );

    assert.strictEqual(
        await getValue(DESTINATION),
        ""
    );

    assert.strictEqual(
        await getValue(DATE),
        ""
    );

    assert.strictEqual(
        await getValue(SEATS),
        "1"
    );

    assert.strictEqual(
        await getValue(VEHICLE),
        ""
    );

    console.log("PASS: Default filter values verified");
}

// ==========================================
// CLEAR FILTERS
// ==========================================

async function clearFilters() {

    await click(CLEAR_BUTTON);

    await verifyDefaultFilters();

    const errors = await driver.findElements(
        SEARCH_ERROR
    );

    assert.strictEqual(
        errors.length,
        0,
        "Search error remained after clearing filters"
    );

    console.log("PASS: Clear Filters reset the form");
}

// ==========================================
// WAIT FOR SEARCH COMPLETION
// ==========================================

async function waitForSearch() {

    await driver.wait(
        async () => {

            const buttons = await driver.findElements(
                SEARCH_BUTTON
            );

            if (buttons.length === 0) {
                return false;
            }

            const buttonText =
                await buttons[0].getText();

            if (buttonText !== "Search Rides") {
                return false;
            }

            const section = await driver.findElement(
                RESULTS_SECTION
            );

            const resultText =
                await section.getText();

            return (
                /\d+\s+rides found/i.test(resultText) ||
                resultText.includes("Something went wrong")
            );
        },
        WAIT
    );

    const errors = await driver.findElements(
        SEARCH_ERROR
    );

    if (errors.length > 0) {

        const section = await driver.findElement(
            RESULTS_SECTION
        );

        assert.fail(
            `Search returned an application error:\n${await section.getText()}`
        );
    }

    const section = await driver.findElement(
        RESULTS_SECTION
    );

    const resultText = await section.getText();

    const countMatch = resultText.match(
        /(\d+)\s+rides found/i
    );

    assert.ok(
        countMatch,
        "Search result count is missing"
    );

    const count = Number(countMatch[1]);

    const links = await driver.findElements(
        RESULT_LINKS
    );

    assert.strictEqual(
        links.length,
        count,
        "Displayed ride count does not match ride cards"
    );

    console.log(`Search completed: ${count} rides found`);

    if (count === 0) {

        await visible(NO_RESULTS);

        console.log(
            "PASS: No matching rides message displayed"
        );
    }

    return count;
}

// ==========================================
// PERFORM SEARCH
// ==========================================

async function searchRides(filters) {

    await fill(SOURCE, filters.source);

    await fill(DESTINATION, filters.destination);

    await setDate(filters.date);

    await selectOption(
        SEATS,
        filters.seats
    );

    await selectOption(
        VEHICLE,
        filters.vehicle
    );

    await click(SEARCH_BUTTON);

    return await waitForSearch();
}

// ==========================================
// VERIFY DISPLAYED RIDE CARDS
// ==========================================

async function verifyResultCards(filters) {

    const links = await driver.findElements(
        RESULT_LINKS
    );

    const expectedDate =
        await driver.executeScript(
            `
            return new Date(arguments[0])
                .toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC"
                });
            `,
            filters.date
        );

    for (const link of links) {

        const card = await link.findElement(
            By.xpath("..")
        );

        const cardText = await card.getText();

        const journey = await card.findElement(
            By.tagName("h3")
        );

        const journeyText = await journey.getText();

        const locations = journeyText.split("→");

        assert.strictEqual(
            locations.length,
            2,
            "Ride journey details are incomplete"
        );

        assert.ok(
            locations[0].trim().toLowerCase().includes(
                filters.source.toLowerCase()
            ),
            "Starting point does not match search filter"
        );

        assert.ok(
            locations[1].trim().toLowerCase().includes(
                filters.destination.toLowerCase()
            ),
            "Destination does not match search filter"
        );

        assert.ok(
            cardText.includes(expectedDate),
            "Ride date does not match search filter"
        );

        const seatMatch = cardText.match(
            /(\d+)\s+seats available\s*\/\s*(\d+)\s+total/i
        );

        assert.ok(
            seatMatch,
            "Ride seat information is missing"
        );

        const availableSeats = Number(seatMatch[1]);
        const totalSeats = Number(seatMatch[2]);

        assert.ok(
            availableSeats >= Number(filters.seats),
            "Ride does not satisfy minimum seats filter"
        );

        assert.ok(
            availableSeats <= totalSeats,
            "Available seats exceed total seats"
        );

        if (filters.vehicle) {

            const lines = cardText.split("\n");

            assert.ok(
                lines.some(
                    line =>
                        line.trim() === filters.vehicle ||
                        line.trim().startsWith(
                            `${filters.vehicle} (`
                        ) ||
                        line.trim().startsWith(
                            `${filters.vehicle} ·`
                        )
                ),
                "Vehicle does not match search filter"
            );
        }

        assert.ok(
            cardText.includes("Available"),
            "Ride availability status is missing"
        );

        assert.ok(
            cardText.includes("Ride hosted by"),
            "Host information is missing"
        );

        assert.strictEqual(
            await link.getText(),
            "View Details"
        );

        const href = await link.getAttribute("href");

        assert.ok(
            new URL(href).pathname.startsWith("/ride/")
        );

        console.log(
            `PASS: Matching ride verified — ${journeyText}`
        );
    }
}

// ==========================================
// TEST SUITE
// ==========================================

describe("EcoPool - Ride Discovery UI Testing", function () {

    this.timeout(180000);

    before(function () {

        assert.ok(
            BASE_URL,
            "BASE_URL is missing from .env"
        );

        assert.ok(
            STUDENT_ID,
            "REG_STUDENT_ID is missing from .env"
        );

        assert.ok(
            STUDENT_PASSWORD,
            "REG_STUDENT_PASSWORD is missing from .env"
        );

        console.log(
            "Environment configuration verified"
        );
    });

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await login();
    });

    afterEach(async function () {

        if (driver) {

            await driver.quit();

            driver = null;
        }
    });

    // ======================================
    // TC-19 — FIND RIDES DEFAULT INTERFACE
    // ======================================

    it(
        "TC-19: Should display the Find Rides interface and default available rides",
        async function () {

            await openFindRides();

            await verifyText("Starting Point");
            await verifyText("Destination");
            await verifyText("Travel Date");
            await verifyText("Minimum Seats");
            await verifyText("Vehicle Type");

            await visible(SEARCH_BUTTON);
            await visible(CLEAR_BUTTON);

            await verifyDefaultFilters();

            assert.strictEqual(
                await getOptions(SEATS).then(
                    options => options.join(",")
                ),
                "1,2,3,4,5,6,7"
            );

            assert.deepStrictEqual(
                await getOptions(VEHICLE),
                ["", "Car", "Bike", "Other"]
            );

            console.log(
                "PASS: Search controls and options verified"
            );

            const dashboard = await visible(
                By.linkText("Dashboard")
            );

            assert.strictEqual(
                new URL(
                    await dashboard.getAttribute("href")
                ).pathname,
                "/student-dashboard"
            );

            const profile = await visible(
                By.linkText("My Profile")
            );

            assert.strictEqual(
                new URL(
                    await profile.getAttribute("href")
                ).pathname,
                "/profile"
            );

            console.log(
                "PASS: Navigation links verified"
            );

            await driver.sleep(2000);

            const section = await driver.findElement(
                RESULTS_SECTION
            );

            const sectionText = await section.getText();

            const links = await driver.findElements(
                RESULT_LINKS
            );

            console.log(
                `Default ride cards displayed: ${links.length}`
            );

            console.log(
                `Initial results section:\n${sectionText}`
            );

            // FR-10 requires rides to be displayed
            // automatically without performing a search.

            assert.ok(
                !sectionText.includes(
                    "Search to discover available rides"
                ),
                "FR-10 violation: Available rides are not loaded by default. The user must perform a search first."
            );

            assert.ok(
                links.length > 0 ||
                /\d+\s+rides found/i.test(sectionText) ||
                /no (available )?rides/i.test(sectionText),
                "Default available rides or an appropriate empty state must be displayed"
            );

            console.log(
                "PASS: Default available rides interface verified"
            );
        }
    );

    // ======================================
    // TC-20 — INDIVIDUAL SEARCH FILTERS
    // ======================================

    it(
        "TC-20: Should validate individual search filters and mandatory inputs",
        async function () {

            await openFindRides();

            await verifyDefaultFilters();

            // Empty mandatory fields

            assert.ok(
                (await validity(SOURCE)).valueMissing
            );

            assert.ok(
                (await validity(DESTINATION)).valueMissing
            );

            assert.ok(
                (await validity(DATE)).valueMissing
            );

            await click(SEARCH_BUTTON);

            assert.ok(
                (await validity(SOURCE)).valueMissing
            );

            console.log(
                "PASS: Empty mandatory fields rejected"
            );

            // Missing destination

            await fill(SOURCE, "Hubballi");

            assert.ok(
                (await validity(DESTINATION)).valueMissing
            );

            console.log(
                "PASS: Destination is mandatory"
            );

            // Missing date

            await fill(DESTINATION, "Dharwad");

            assert.ok(
                (await validity(DATE)).valueMissing
            );

            console.log(
                "PASS: Travel date is mandatory"
            );

            // Past date

            const yesterday = await localDate(-1);

            await setDate(yesterday);

            assert.ok(
                (await validity(DATE)).rangeUnderflow,
                "Past date should be invalid"
            );

            console.log(
                "PASS: Past date rejected"
            );

            // Today and future dates

            const today = await localDate(0);

            const tomorrow = await localDate(1);

            const futureDate = await localDate(7);

            const dateInput = await visible(DATE);

            assert.strictEqual(
                await dateInput.getAttribute("min"),
                today
            );

            for (const date of [
                today,
                tomorrow,
                futureDate
            ]) {

                await setDate(date);

                assert.ok(
                    (await validity(DATE)).valid
                );

                console.log(
                    `PASS: Valid date accepted — ${date}`
                );
            }

            // Identical locations

            await fill(SOURCE, "Hubballi");

            await fill(DESTINATION, "Hubballi");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Starting location and destination cannot be the same."
            );

            console.log(
                "PASS: Identical locations rejected"
            );

            // Case-insensitive identical locations

            await fill(DESTINATION, "HUBBALLI");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Starting location and destination cannot be the same."
            );

            console.log(
                "PASS: Case-insensitive duplicate rejected"
            );

            // Whitespace-only source

            await fill(SOURCE, "   ");

            await fill(DESTINATION, "Dharwad");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Please enter starting location, destination and travel date."
            );

            console.log(
                "PASS: Whitespace-only location rejected"
            );

            // Valid locations

            await fill(SOURCE, "Hubballi");

            await fill(DESTINATION, "Dharwad");

            assert.ok(
                (await validity(SOURCE)).valid
            );

            assert.ok(
                (await validity(DESTINATION)).valid
            );

            console.log(
                "PASS: Different locations accepted"
            );

            // Minimum seats options

            assert.deepStrictEqual(
                await getOptions(SEATS),
                ["1", "2", "3", "4", "5", "6", "7"]
            );

            for (let seats = 1; seats <= 7; seats++) {

                await selectOption(
                    SEATS,
                    String(seats)
                );

                console.log(
                    `PASS: Minimum seats selected — ${seats}`
                );
            }

            // Vehicle options

            assert.deepStrictEqual(
                await getOptions(VEHICLE),
                ["", "Car", "Bike", "Other"]
            );

            for (const vehicle of [
                "",
                "Car",
                "Bike",
                "Other"
            ]) {

                await selectOption(
                    VEHICLE,
                    vehicle
                );

                console.log(
                    `PASS: Vehicle selected — ${vehicle || "All Vehicles"}`
                );
            }

            // Clear Filters

            await clearFilters();

            // FR-11 departure time filter

            const timeControls = await driver.findElements(
                By.xpath(
                    "//main//form//input[@type='time'] | " +
                    "//main//form//label[contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'departure time')]/following-sibling::*[self::input or self::select]"
                )
            );

            let visibleTimeControl = false;

            for (const control of timeControls) {

                if (await control.isDisplayed()) {

                    visibleTimeControl = true;

                    break;
                }
            }

            console.log(
                `Departure time filter available: ${visibleTimeControl}`
            );

            assert.ok(
                visibleTimeControl,
                "FR-11 violation: Departure time search filter is missing."
            );

            console.log(
                "PASS: Departure time filter displayed"
            );
        }
    );

    // ======================================
    // TC-21 — COMBINED SEARCH FILTERS
    // ======================================

    it(
        "TC-21: Should apply combined filters and handle no matching rides",
        async function () {

            await openFindRides();

            const tomorrow = await localDate(1);

            let matchingRides = 0;

            const combinations = [

                {
                    source: "Hubballi",
                    destination: "Dharwad",
                    date: tomorrow,
                    seats: "1",
                    vehicle: ""
                },

                {
                    source: "Hubballi",
                    destination: "Dharwad",
                    date: tomorrow,
                    seats: "2",
                    vehicle: "Car"
                },

                {
                    source: "Hubballi",
                    destination: "Dharwad",
                    date: tomorrow,
                    seats: "1",
                    vehicle: "Bike"
                },

                {
                    source: "Hubballi",
                    destination: "Dharwad",
                    date: tomorrow,
                    seats: "7",
                    vehicle: "Other"
                }
            ];

            for (const filters of combinations) {

                console.log(
                    "\nTesting combined filters:",
                    JSON.stringify(filters)
                );

                const count = await searchRides(
                    filters
                );

                if (count > 0) {

                    await verifyResultCards(filters);

                    matchingRides += count;
                }

                await clearFilters();
            }

            // Deliberately non-matching search

            const uniqueValue = Date.now().toString();

            const noMatchFilters = {

                source: `SeleniumUnknownSource${uniqueValue}`,

                destination:
                    `SeleniumUnknownDestination${uniqueValue}`,

                date: tomorrow,

                seats: "7",

                vehicle: "Car"
            };

            console.log(
                "\nTesting deliberately non-matching search"
            );

            const noMatchCount = await searchRides(
                noMatchFilters
            );

            assert.strictEqual(
                noMatchCount,
                0,
                "Non-matching search returned unexpected rides"
            );

            await verifyText(
                "No rides found matching your search."
            );

            await verifyText(
                "Try changing your search filters to find available rides."
            );

            console.log(
                "PASS: Non-matching search handled correctly"
            );

            // Clear Filters from no-results section

            const noResultsClear = By.xpath(
                "//section[.//h2[normalize-space()='Available Rides']]//button[normalize-space()='Clear Filters']"
            );

            await click(noResultsClear);

            await verifyDefaultFilters();

            const remainingCards =
                await driver.findElements(RESULT_LINKS);

            assert.strictEqual(
                remainingCards.length,
                0,
                "Ride cards remained after clearing filters"
            );

            const remainingNoResults =
                await driver.findElements(NO_RESULTS);

            assert.strictEqual(
                remainingNoResults.length,
                0,
                "Previous no-results message remained"
            );

            console.log(
                "PASS: No-results Clear Filters button works"
            );

            console.log(
                `Total matching ride cards verified: ${matchingRides}`
            );

            if (matchingRides === 0) {

                console.log(
                    "BLOCKED: Positive combined-filter verification requires matching published rides."
                );

                this.skip();
            }

            console.log(
                "PASS: Combined filter result verification completed"
            );
        }
    );
});