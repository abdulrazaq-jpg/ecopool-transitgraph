require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const {
    Builder,
    By,
    until,
    Key,
    error
} = require("selenium-webdriver");

const assert = require("assert");

// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

const BASE_URL = (process.env.BASE_URL || "").replace(/\/+$/, "");

const STUDENT_ID = process.env.REG_STUDENT_ID;
const STUDENT_PASSWORD = process.env.REG_STUDENT_PASSWORD;

const RIDE_ID = process.env.TEST_RIDE_ID;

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

const DATE = By.css(
    'main form input[type="date"]'
);

const TIME = By.css(
    'main form input[type="time"]'
);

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

const DEFAULT_EMPTY = By.xpath(
    "//h3[normalize-space()='No available rides in your community.']"
);

const SEARCH_ERROR = By.xpath(
    "//h3[normalize-space()='Something went wrong']"
);

// ==========================================
// GENERAL HELPER FUNCTIONS
// ==========================================

function textLocator(text) {
    return By.xpath(
        `//*[normalize-space(.)='${text}']`
    );
}

async function visible(locator) {
    return await driver.wait(async () => {
        try {
            const elements = await driver.findElements(locator);

            for (const element of elements) {
                if (await element.isDisplayed()) {
                    return element;
                }
            }

            return false;

        } catch (err) {
            if (err instanceof error.StaleElementReferenceError) {
                return false;
            }

            throw err;
        }
    }, WAIT, `Element not visible: ${locator}`);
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

async function setNativeValue(locator, value) {
    const element = await visible(locator);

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

async function setDate(value) {
    await setNativeValue(DATE, value);
}

async function setTime(value) {
    await setNativeValue(TIME, value);
}

async function verifyPath(expectedPath) {
    await driver.wait(async () => {
        const currentURL = await driver.getCurrentUrl();

        return new URL(currentURL).pathname === expectedPath;
    }, WAIT, `Expected navigation to ${expectedPath}`);
}

async function field(label) {
    const element = await visible(
        By.xpath(
            `//main//p[normalize-space(.)='${label}']/following-sibling::*[1]`
        )
    );

    return (await element.getText()).trim();
}

// ==========================================
// BROWSER AND LOGIN
// ==========================================

async function startBrowser() {
    driver = await new Builder()
        .forBrowser("chrome")
        .build();

    await driver.manage()
        .window()
        .maximize();
}

async function login(account = null) {
    const credentials = account || {
        label: "Student",
        id: STUDENT_ID,
        password: STUDENT_PASSWORD,
        path: "/student-dashboard"
    };

    assert.ok(
        credentials.id && credentials.password,
        `${credentials.label} credentials missing`
    );

    await driver.get(`${BASE_URL}/login`);

    await fill(
        By.id("institutionalId"),
        credentials.id
    );

    await fill(
        By.id("password"),
        credentials.password
    );

    await click(
        By.css('form button[type="submit"]')
    );

    await verifyPath(credentials.path);

    console.log(
        `${credentials.label} login successful`
    );
}

async function switchAccount(account) {
    if (driver) {
        await driver.quit();
        driver = null;
    }

    await startBrowser();

    await login(account);

    await openFindRides();

    const dashboard = await visible(
        By.linkText("Dashboard")
    );

    assert.strictEqual(
        new URL(
            await dashboard.getAttribute("href")
        ).pathname,
        account.path
    );
}

// ==========================================
// CONTROLLED RIDE FIXTURE
// ==========================================

async function readControlledRide() {
    assert.match(
        RIDE_ID || "",
        /^[a-f0-9]{24}$/i,
        "Invalid TEST_RIDE_ID"
    );

    const ridePath = `/ride/${RIDE_ID}`;

    await driver.get(`${BASE_URL}${ridePath}`);

    await verifyPath(ridePath);

    await verifyText("Ride Details");

    const source = await field("Starting Point");

    const destination = await field("Destination");

    const dateText = await field("Travel Date");

    const time = await field("Departure Time");

    const seats = await field("Available Seats");

    const vehicle = await field("Vehicle");

    const dateMatch = dateText.match(
        /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/
    );

    assert.ok(
        dateMatch,
        `Unexpected travel date: ${dateText}`
    );

    const months = [
        "jan", "feb", "mar", "apr",
        "may", "jun", "jul", "aug",
        "sep", "oct", "nov", "dec"
    ];

    const month = months.indexOf(
        dateMatch[2]
            .slice(0, 3)
            .toLowerCase()
    ) + 1;

    assert.ok(month > 0, "Invalid travel month");

    const date =
        `${dateMatch[3]}-` +
        `${String(month).padStart(2, "0")}-` +
        `${dateMatch[1].padStart(2, "0")}`;

    assert.match(
        time,
        /^([01]\d|2[0-3]):[0-5]\d$/
    );

    const departure = Date.parse(
        `${date}T${time}:00+05:30`
    );

    assert.ok(
        Number.isFinite(departure),
        "Invalid controlled ride departure"
    );

    const active = (
        await driver.findElements(
            textLocator("Available Ride")
        )
    ).length > 0;

    const eligible =
        active &&
        departure > Date.now() &&
        /^4\s*\/\s*4$/.test(seats) &&
        /^Car(?:\s|$)/.test(vehicle);

    console.log(`Controlled ride: ${RIDE_ID}`);
    console.log(`Route: ${source} → ${destination}`);
    console.log(`Travel date: ${date}`);
    console.log(`Departure time: ${time}`);
    console.log(`Vehicle: ${vehicle}`);
    console.log(`Available seats: ${seats}`);
    console.log(`Eligible fixture: ${eligible}`);

    return {
        ridePath,
        source,
        destination,
        date,
        dateText,
        time,
        seats,
        vehicle,
        departure,
        eligible
    };
}

function requireEligibleFixture(fixture, context) {
    if (!fixture.eligible) {
        console.log(
            "BLOCKED: Expected an active future Car ride with 4/4 seats."
        );

        console.log(
            "The controlled ride fixture must be restored or replaced."
        );

        context.skip();
    }

    console.log(
        "PASS: Controlled ride fixture verified"
    );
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
    await visible(TIME);
    await visible(SEATS);
    await visible(VEHICLE);

    const paths = await waitForDefaultRides();

    console.log("Find Rides page opened");

    return paths;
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
        await getValue(TIME),
        "",
        "Departure time should be empty by default"
    );

    assert.strictEqual(
        await getValue(SEATS),
        "1"
    );

    assert.strictEqual(
        await getValue(VEHICLE),
        ""
    );

    console.log(
        "PASS: Default filter values verified"
    );
}

// ==========================================
// GET DISPLAYED RIDE PATHS
// ==========================================

async function getResultPaths() {
    const links = await driver.findElements(
        RESULT_LINKS
    );

    const paths = [];

    for (const link of links) {
        const href = await link.getAttribute("href");

        paths.push(
            new URL(href).pathname
        );
    }

    assert.strictEqual(
        new Set(paths).size,
        paths.length,
        "Duplicate ride cards detected"
    );

    return paths.sort();
}

// ==========================================
// WAIT FOR DEFAULT OR FILTERED RESULTS
// ==========================================

async function waitForResults(mode) {
    const defaultMode = mode === "default";

    const countPattern = defaultMode
        ? /(\d+)\s+rides available/i
        : /(\d+)\s+rides found/i;

    await driver.wait(async () => {
        try {
            const sections = await driver.findElements(
                RESULTS_SECTION
            );

            if (sections.length === 0) {
                return false;
            }

            const text = await sections[0].getText();

            if (
                text.includes("Something went wrong") ||
                text.includes("Unable to load rides")
            ) {
                return true;
            }

            if (
                text.includes("Loading available rides...") ||
                text.includes("Searching for available rides...") ||
                text.includes("Searching for rides...")
            ) {
                return false;
            }

            return countPattern.test(text);

        } catch (err) {
            if (err instanceof error.StaleElementReferenceError) {
                return false;
            }

            throw err;
        }

    }, WAIT, `${mode} ride results did not finish loading`);

    const section = await visible(RESULTS_SECTION);

    const resultText = await section.getText();

    assert.ok(
        !resultText.includes("Something went wrong") &&
        !resultText.includes("Unable to load rides"),
        `Application returned a ride discovery error:\n${resultText}`
    );

    assert.ok(
        !resultText.includes(
            "Search to discover available rides"
        ),
        "FR-10 violation: Available rides are not loaded by default"
    );

    const countMatch = resultText.match(
        countPattern
    );

    assert.ok(
        countMatch,
        `${mode} ride result count is missing`
    );

    const count = Number(countMatch[1]);

    const paths = await getResultPaths();

    assert.strictEqual(
        paths.length,
        count,
        "Displayed ride count does not match ride cards"
    );

    if (count === 0) {
        await visible(
            defaultMode
                ? DEFAULT_EMPTY
                : NO_RESULTS
        );

        console.log(
            defaultMode
                ? "PASS: Default empty-state message displayed"
                : "PASS: No matching rides message displayed"
        );
    }

    const incorrectEmptyState = defaultMode
        ? NO_RESULTS
        : DEFAULT_EMPTY;

    assert.strictEqual(
        (
            await driver.findElements(
                incorrectEmptyState
            )
        ).length,
        0,
        "Incorrect empty-state message displayed"
    );

    console.log(
        `${defaultMode ? "Default discovery" : "Search"} completed: ${count} rides`
    );

    return {
        count,
        paths
    };
}

async function waitForDefaultRides() {
    const result = await waitForResults("default");

    return result.paths;
}

async function waitForSearch() {
    const result = await waitForResults("search");

    return result.count;
}

// ==========================================
// CLEAR FILTERS
// ==========================================

async function clearFilters() {
    await click(CLEAR_BUTTON);

    await verifyDefaultFilters();

    const paths = await waitForDefaultRides();

    assert.strictEqual(
        (
            await driver.findElements(
                SEARCH_ERROR
            )
        ).length,
        0,
        "Search error remained after clearing filters"
    );

    console.log(
        "PASS: Clear Filters reset the form and restored default rides"
    );

    return paths;
}

// ==========================================
// PERFORM SEARCH
// ==========================================

async function searchRides(filters) {
    await fill(
        SOURCE,
        filters.source
    );

    await fill(
        DESTINATION,
        filters.destination
    );

    await setDate(filters.date);

    await setTime(
        filters.departureTime || ""
    );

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

    const expectedDate = await driver.executeScript(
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

        // Departure time filter verification.

        if (filters.departureTime) {
            const displayedTimes =
                cardText.match(/\b\d{2}:\d{2}\b/g) || [];

            assert.ok(
                displayedTimes.includes(
                    filters.departureTime
                ),
                `Ride does not match departure time ${filters.departureTime}`
            );

            console.log(
                `PASS: Departure time matched — ${filters.departureTime}`
            );
        }

        // Seat availability verification.

        const seatMatch = cardText.match(
            /(\d+)\s+seats available\s*\/\s*(\d+)\s+total/i
        );

        assert.ok(
            seatMatch,
            "Ride seat information is missing"
        );

        const availableSeats = Number(
            seatMatch[1]
        );

        const totalSeats = Number(
            seatMatch[2]
        );

        assert.ok(
            availableSeats >= Number(filters.seats),
            "Ride does not satisfy minimum seats filter"
        );

        assert.ok(
            availableSeats <= totalSeats,
            "Available seats exceed total seats"
        );

        assert.ok(
            availableSeats > 0,
            "Full ride appeared in search results"
        );

        // Vehicle filter verification.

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

    this.timeout(300000);

    before(function () {
        assert.ok(
            BASE_URL,
            "BASE_URL is missing"
        );

        assert.ok(
            STUDENT_ID,
            "REG_STUDENT_ID is missing from .env"
        );

        assert.ok(
            STUDENT_PASSWORD,
            "REG_STUDENT_PASSWORD is missing from .env"
        );

        assert.match(
            RIDE_ID || "",
            /^[a-f0-9]{24}$/i,
            "Invalid TEST_RIDE_ID"
        );

        console.log(
            "Environment configuration verified"
        );

        console.log(
            `Testing target: ${BASE_URL}`
        );
    });

    beforeEach(async function () {
        await startBrowser();

        await login();
    });

    afterEach(async function () {
        if (driver) {
            await driver.quit();

            driver = null;
        }
    });

    // ======================================
    // TC-19 — DEFAULT AVAILABLE RIDES
    // ======================================

    it(
        "TC-19: Should display the Find Rides interface and default available rides",
        async function () {

            console.log(
                "\n========== TC-19 START =========="
            );

            // ==================================
            // PHASE 1: VERIFY CONTROLLED FIXTURE
            // ==================================

            console.log(
                "\n--- Phase 1: Controlled fixture ---"
            );

            const fixture = await readControlledRide();

            requireEligibleFixture(
                fixture,
                this
            );

            // ==================================
            // PHASE 2: DEFAULT INTERFACE
            // ==================================

            console.log(
                "\n--- Phase 2: Default interface ---"
            );

            const initialPaths = await openFindRides();

            await verifyText("Starting Point");
            await verifyText("Destination");
            await verifyText("Travel Date");
            await verifyText("Departure Time");
            await verifyText("Minimum Seats");
            await verifyText("Vehicle Type");

            await visible(SEARCH_BUTTON);

            await visible(CLEAR_BUTTON);

            await verifyDefaultFilters();

            assert.deepStrictEqual(
                await getOptions(SEATS),
                ["1", "2", "3", "4", "5", "6", "7"]
            );

            assert.deepStrictEqual(
                await getOptions(VEHICLE),
                ["", "Car", "Bike", "Other"]
            );

            console.log(
                "PASS: Search controls and options verified"
            );

            // ==================================
            // PHASE 3: NAVIGATION LINKS
            // ==================================

            console.log(
                "\n--- Phase 3: Navigation links ---"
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

            // ==================================
            // PHASE 4: AUTOMATIC RIDE DISCOVERY
            // ==================================

            console.log(
                "\n--- Phase 4: Automatic ride discovery ---"
            );

            assert.ok(
                initialPaths.includes(fixture.ridePath),
                "FR-10 violation: Eligible controlled ride missing from default results"
            );

            console.log(
                "PASS: Controlled ride displayed without performing a search"
            );

            console.log(
                `Default ride cards displayed: ${initialPaths.length}`
            );

            const section = await visible(
                RESULTS_SECTION
            );

            console.log(
                `Default results:\n${await section.getText()}`
            );

            // ==================================
            // PHASE 5: UNAVAILABLE RIDE EXCLUSION
            // ==================================

            console.log(
                "\n--- Phase 5: Unavailable ride exclusion ---"
            );

            const unavailableFixtures = [
                {
                    key: "TEST_BIKE_RIDE_ID",
                    label: "Full Bike ride"
                },
                {
                    key: "TEST_CANCELLED_RIDE_ID",
                    label: "Cancelled ride"
                },
                {
                    key: "TEST_EXPIRED_RIDE_ID",
                    label: "Expired ride"
                }
            ];

            for (const item of unavailableFixtures) {
                const unavailableId =
                    process.env[item.key];

                assert.match(
                    unavailableId || "",
                    /^[a-f0-9]{24}$/i,
                    `${item.key} is missing or invalid`
                );

                assert.notStrictEqual(
                    unavailableId,
                    RIDE_ID,
                    "Unavailable fixture cannot be the eligible controlled ride"
                );

                assert.ok(
                    !initialPaths.includes(
                        `/ride/${unavailableId}`
                    ),
                    `${item.label} incorrectly displayed`
                );

                console.log(
                    `PASS: ${item.label} excluded`
                );
            }

            // ==================================
            // PHASE 6: REFRESH PERSISTENCE
            // ==================================

            console.log(
                "\n--- Phase 6: Refresh persistence ---"
            );

            await driver.navigate().refresh();

            await verifyText("Find Your Ride");

            await verifyDefaultFilters();

            const refreshedPaths =
                await waitForDefaultRides();

            assert.deepStrictEqual(
                refreshedPaths,
                initialPaths,
                "Default available rides changed after refresh"
            );

            console.log(
                "PASS: Default available rides persisted after refresh"
            );

            // ==================================
            // PHASE 7: CLEAR FILTERS
            // ==================================

            console.log(
                "\n--- Phase 7: Clear Filters ---"
            );

            await fill(SOURCE, "Hubli");

            await fill(DESTINATION, "Dharwad");

            await setDate(
                await localDate(1)
            );

            await setTime("09:30");

            await selectOption(SEATS, "3");

            await selectOption(VEHICLE, "Car");

            const restoredPaths = await clearFilters();

            assert.deepStrictEqual(
                restoredPaths,
                initialPaths,
                "Clear Filters did not restore default results"
            );

            console.log(
                "PASS: All filters reset and default rides restored"
            );

            // ==================================
            // FINAL SUMMARY
            // ==================================

            console.log(
                "\n--- TC-19 Final Summary ---"
            );

            console.log(
                "PASS: Default interface and filter controls"
            );

            console.log(
                "PASS: Automatic available ride loading"
            );

            console.log(
                "PASS: Eligible controlled ride displayed"
            );

            console.log(
                "PASS: Full, cancelled and expired fixture exclusion"
            );

            console.log(
                "PASS: Refresh persistence"
            );

            console.log(
                "PASS: Clear Filters restoration"
            );

            console.log(
                "No ride or request data modified"
            );

            console.log(
                "TC-19 completed successfully"
            );
        }
    );

    // ======================================
    // TC-20 — INDIVIDUAL SEARCH FILTERS
    // ======================================

    it(
        "TC-20: Should validate individual search filters and mandatory inputs",
        async function () {

            this.timeout(300000);

            console.log(
                "\n========== TC-20 START =========="
            );

            // ==================================
            // PHASE 1: MANDATORY FIELDS
            // ==================================

            console.log(
                "\n--- Phase 1: Mandatory fields ---"
            );

            await openFindRides();

            await verifyDefaultFilters();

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

            await fill(SOURCE, "Hubballi");

            assert.ok(
                (await validity(DESTINATION)).valueMissing
            );

            console.log(
                "PASS: Destination is mandatory"
            );

            await fill(
                DESTINATION,
                "Dharwad"
            );

            assert.ok(
                (await validity(DATE)).valueMissing
            );

            console.log(
                "PASS: Travel date is mandatory"
            );

            // ==================================
            // PHASE 2: DATE VALIDATION
            // ==================================

            console.log(
                "\n--- Phase 2: Date validation ---"
            );

            const yesterday = await localDate(-1);

            await setDate(yesterday);

            assert.ok(
                (await validity(DATE)).rangeUnderflow,
                "Past date should be invalid"
            );

            console.log(
                "PASS: Past date rejected"
            );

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

            // ==================================
            // PHASE 3: LOCATION VALIDATION
            // ==================================

            console.log(
                "\n--- Phase 3: Location validation ---"
            );

            await fill(SOURCE, "Hubballi");

            await fill(DESTINATION, "Hubballi");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Starting location and destination cannot be the same."
            );

            console.log(
                "PASS: Identical locations rejected"
            );

            await fill(DESTINATION, "HUBBALLI");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Starting location and destination cannot be the same."
            );

            console.log(
                "PASS: Case-insensitive duplicate rejected"
            );

            await fill(SOURCE, "   ");

            await fill(DESTINATION, "Dharwad");

            await click(SEARCH_BUTTON);

            await verifyText(
                "Please enter starting location, destination and travel date."
            );

            console.log(
                "PASS: Whitespace-only location rejected"
            );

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

            // ==================================
            // PHASE 4: MINIMUM SEATS
            // ==================================

            console.log(
                "\n--- Phase 4: Minimum seats ---"
            );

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

            // ==================================
            // PHASE 5: VEHICLE OPTIONS
            // ==================================

            console.log(
                "\n--- Phase 5: Vehicle options ---"
            );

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

            await clearFilters();

            // ==================================
            // PHASE 6: DEPARTURE TIME VALIDATION
            // ==================================

            console.log(
                "\n--- Phase 6: Departure time validation ---"
            );

            await verifyText("Departure Time");

            const timeInput = await visible(TIME);

            assert.strictEqual(
                await timeInput.getAttribute("type"),
                "time"
            );

            assert.strictEqual(
                await driver.executeScript(
                    "return arguments[0].required;",
                    timeInput
                ),
                false,
                "Departure time should be optional"
            );

            assert.ok(
                (await validity(TIME)).valid,
                "Empty optional departure time should be valid"
            );

            console.log(
                "PASS: Departure time is optional"
            );

            for (const time of [
                "00:00",
                "09:30",
                "11:34",
                "12:00",
                "23:59"
            ]) {
                await setTime(time);

                assert.ok(
                    (await validity(TIME)).valid,
                    `Valid departure time rejected: ${time}`
                );

                console.log(
                    `PASS: Valid departure time accepted — ${time}`
                );
            }

            await setTime("");

            assert.strictEqual(
                await getValue(TIME),
                ""
            );

            assert.ok(
                (await validity(TIME)).valid
            );

            console.log(
                "PASS: Departure time can be cleared"
            );

            // ==================================
            // PHASE 7: CONTROLLED RIDE FIXTURE
            // ==================================

            console.log(
                "\n--- Phase 7: Controlled ride fixture ---"
            );

            const fixture = await readControlledRide();

            requireEligibleFixture(
                fixture,
                this
            );

            const filters = {
                source: fixture.source,
                destination: fixture.destination,
                date: fixture.date,
                seats: "1",
                vehicle: "Car",
                departureTime: ""
            };

            const differentTime =
                fixture.time === "12:00"
                    ? "12:01"
                    : "12:00";

            await openFindRides();

            // ==================================
            // PHASE 8: SEARCH WITHOUT TIME
            // ==================================

            console.log(
                "\n--- Phase 8: Search without departure time ---"
            );

            await clearFilters();

            await searchRides(filters);

            await verifyResultCards(filters);

            assert.ok(
                (await getResultPaths()).includes(
                    fixture.ridePath
                ),
                "Controlled ride missing when optional time is omitted"
            );

            console.log(
                "PASS: Search works without departure time"
            );

            // ==================================
            // PHASE 9: MATCHING DEPARTURE TIME
            // ==================================

            console.log(
                "\n--- Phase 9: Matching departure time ---"
            );

            const matchingFilters = {
                ...filters,
                departureTime: fixture.time
            };

            await searchRides(matchingFilters);

            await verifyResultCards(matchingFilters);

            assert.ok(
                (await getResultPaths()).includes(
                    fixture.ridePath
                ),
                "Matching departure time did not return controlled ride"
            );

            console.log(
                "PASS: Matching departure time returns controlled ride"
            );

            // ==================================
            // PHASE 10: NON-MATCHING TIME
            // ==================================

            console.log(
                "\n--- Phase 10: Non-matching departure time ---"
            );

            const nonMatchingFilters = {
                ...filters,
                departureTime: differentTime
            };

            await searchRides(nonMatchingFilters);

            await verifyResultCards(nonMatchingFilters);

            assert.ok(
                !(await getResultPaths()).includes(
                    fixture.ridePath
                ),
                "Non-matching departure time returned controlled ride"
            );

            console.log(
                "PASS: Non-matching departure time excludes controlled ride"
            );

            // ==================================
            // PHASE 11: CLEAR FILTERS
            // ==================================

            console.log(
                "\n--- Phase 11: Clear Filters ---"
            );

            const defaultPaths = await clearFilters();

            assert.ok(
                defaultPaths.includes(
                    fixture.ridePath
                ),
                "Clear Filters did not restore the controlled ride"
            );

            assert.strictEqual(
                await getValue(TIME),
                ""
            );

            console.log(
                "PASS: Departure time reset and default rides restored"
            );

            // ==================================
            // FINAL SUMMARY
            // ==================================

            console.log(
                "\n--- TC-20 Final Summary ---"
            );

            console.log(
                "PASS: Mandatory field validation"
            );

            console.log(
                "PASS: Date validation"
            );

            console.log(
                "PASS: Location validation"
            );

            console.log(
                "PASS: Minimum seat options"
            );

            console.log(
                "PASS: Vehicle type options"
            );

            console.log(
                "PASS: Optional departure time"
            );

            console.log(
                "PASS: Valid departure time values"
            );

            console.log(
                "PASS: Matching and non-matching departure time searches"
            );

            console.log(
                "PASS: Clear Filters functionality"
            );

            console.log(
                "No ride or request data modified"
            );

            console.log(
                "TC-20 completed successfully"
            );
        }
    );

    // ======================================
    // TC-21 — COMBINED SEARCH FILTERS
    // ======================================

    it(
        "TC-21: Should apply combined filters and handle no matching rides",
        async function () {

            this.timeout(600000);

            console.log(
                "\n========== TC-21 START =========="
            );

            const accounts = [
                {
                    label: "Host",
                    id: process.env.HOST_STUDENT_ID,
                    password: process.env.HOST_STUDENT_PASSWORD,
                    path: "/student-dashboard"
                },
                {
                    label: "Faculty",
                    id: process.env.REG_FACULTY_ID,
                    password: process.env.REG_FACULTY_PASSWORD,
                    path: "/faculty-dashboard"
                }
            ];

            for (const account of accounts) {
                assert.ok(
                    account.id && account.password,
                    `${account.label} credentials missing`
                );
            }

            assert.notStrictEqual(
                accounts[0].id,
                STUDENT_ID,
                "Host and passenger must differ"
            );

            // ==================================
            // PHASE 1: CONTROLLED FIXTURE
            // ==================================

            console.log(
                "\n--- Phase 1: Controlled ride validation ---"
            );

            const fixture = await readControlledRide();

            requireEligibleFixture(
                fixture,
                this
            );

            const {
                ridePath,
                source,
                destination,
                date,
                dateText,
                time
            } = fixture;

            const base = {
                source,
                destination,
                date,
                seats: "1",
                vehicle: "",
                departureTime: ""
            };

            const nextDate = new Date(
                Date.parse(`${date}T00:00:00Z`) +
                86400000
            ).toISOString().slice(0, 10);

            const differentTime =
                time === "12:00"
                    ? "12:01"
                    : "12:00";

            let completed = 0;

            // ==================================
            // SEARCH ASSERTION HELPER
            // ==================================

            async function check(
                label,
                changes,
                included,
                noResults = false
            ) {

                await clearFilters();

                const filters = {
                    ...base,
                    ...changes
                };

                console.log(
                    `\n${label}: ${JSON.stringify(filters)}`
                );

                const count = await searchRides(
                    filters
                );

                await verifyResultCards(filters);

                const paths = await getResultPaths();

                const controlledMatches = paths.filter(
                    path => path === ridePath
                ).length;

                assert.strictEqual(
                    controlledMatches,
                    included ? 1 : 0,
                    `${label}: controlled ride ${
                        included
                            ? "missing"
                            : "unexpectedly included"
                    }`
                );

                if (noResults) {
                    assert.strictEqual(
                        count,
                        0,
                        "Unknown route returned rides"
                    );

                    await verifyText(
                        "No rides found matching your search."
                    );

                    await verifyText(
                        "Try changing your search filters to find available rides."
                    );
                }

                completed++;

                console.log(
                    `PASS: ${label} — controlled ride ${
                        included
                            ? "included"
                            : "excluded"
                    }`
                );
            }

            // ==================================
            // PHASE 2: POSITIVE SEARCH RESULTS
            // ==================================

            console.log(
                "\n--- Phase 2: Positive combined filters ---"
            );

            const passengerDefaultPaths =
                await openFindRides();

            assert.ok(
                passengerDefaultPaths.includes(ridePath),
                "Controlled ride missing from passenger default results"
            );

            await check(
                "TC-21.1 All vehicles",
                {},
                true
            );

            for (const n of [1, 2, 3, 4]) {
                await check(
                    `TC-21.${n + 1} Car, minimum ${n} seats`,
                    {
                        vehicle: "Car",
                        seats: String(n)
                    },
                    true
                );
            }

            // ==================================
            // PHASE 3: SEAT FILTER BOUNDARIES
            // ==================================

            console.log(
                "\n--- Phase 3: Seat filter boundaries ---"
            );

            await check(
                "TC-21.6 Minimum 5 seats",
                {
                    vehicle: "Car",
                    seats: "5"
                },
                false
            );

            await check(
                "TC-21.7 Minimum 7 seats",
                {
                    vehicle: "Car",
                    seats: "7"
                },
                false
            );

            // ==================================
            // PHASE 4: VEHICLE TYPE FILTERS
            // ==================================

            console.log(
                "\n--- Phase 4: Vehicle type filters ---"
            );

            await check(
                "TC-21.8 Bike filter",
                {
                    vehicle: "Bike"
                },
                false
            );

            await check(
                "TC-21.9 Other filter",
                {
                    vehicle: "Other"
                },
                false
            );

            // ==================================
            // PHASE 5: ROUTE AND DATE FILTERS
            // ==================================

            console.log(
                "\n--- Phase 5: Route and date filters ---"
            );

            await check(
                "TC-21.10 Reversed route",
                {
                    source: destination,
                    destination: source
                },
                false
            );

            await check(
                "TC-21.11 Different date",
                {
                    date: nextDate
                },
                false
            );

            // ==================================
            // PHASE 6: DEPARTURE TIME FILTERS
            // ==================================

            console.log(
                "\n--- Phase 6: Departure time filters ---"
            );

            await check(
                "TC-21.17 Matching departure time",
                {
                    departureTime: time
                },
                true
            );

            await check(
                "TC-21.18 Non-matching departure time",
                {
                    departureTime: differentTime
                },
                false
            );

            await check(
                "TC-21.19 All combined filters",
                {
                    departureTime: time,
                    vehicle: "Car",
                    seats: "4"
                },
                true
            );

            // ==================================
            // PHASE 7: NO MATCHING RIDES
            // ==================================

            console.log(
                "\n--- Phase 7: No matching rides ---"
            );

            const unique = Date.now();

            await check(
                "TC-21.12 Unknown route",
                {
                    source:
                        `SeleniumUnknownSource${unique}`,

                    destination:
                        `SeleniumUnknownDestination${unique}`
                },
                false,
                true
            );

            // Clear Filters from no-results section.

            await click(
                By.xpath(
                    "//section[.//h2[normalize-space()='Available Rides']]//button[normalize-space()='Clear Filters']"
                )
            );

            await verifyDefaultFilters();

            const restoredPaths =
                await waitForDefaultRides();

            assert.strictEqual(
                (
                    await driver.findElements(
                        NO_RESULTS
                    )
                ).length,
                0
            );

            assert.ok(
                restoredPaths.includes(ridePath),
                "Default controlled ride not restored after clearing no-results search"
            );

            assert.deepStrictEqual(
                restoredPaths,
                passengerDefaultPaths,
                "Default ride list was not restored"
            );

            console.log(
                "PASS: Default rides restored from no-results section"
            );

            // ==================================
            // PHASE 8: RIDE DETAILS NAVIGATION
            // ==================================

            console.log(
                "\n--- Phase 8: Matching ride navigation ---"
            );

            await clearFilters();

            const navigationFilters = {
                ...base,
                vehicle: "Car",
                departureTime: time
            };

            await searchRides(navigationFilters);

            await verifyResultCards(
                navigationFilters
            );

            await click(
                By.css(
                    `main a[href="${ridePath}"]`
                )
            );

            await verifyPath(ridePath);

            await verifyText("Ride Details");

            assert.strictEqual(
                await field("Starting Point"),
                source
            );

            assert.strictEqual(
                await field("Destination"),
                destination
            );

            assert.strictEqual(
                await field("Travel Date"),
                dateText
            );

            assert.strictEqual(
                await field("Departure Time"),
                time
            );

            completed++;

            console.log(
                "PASS: TC-21.15 Matching result opens exact controlled ride"
            );

            // ==================================
            // PHASE 9: HOST OWN-RIDE EXCLUSION
            // ==================================

            console.log(
                "\n--- Phase 9: Host own-ride exclusion ---"
            );

            await switchAccount(accounts[0]);

            const hostDefaultPaths =
                await waitForDefaultRides();

            assert.ok(
                !hostDefaultPaths.includes(ridePath),
                "Host's own ride incorrectly appeared in default results"
            );

            console.log(
                "PASS: Own ride excluded from default discovery"
            );

            await check(
                "TC-21.13 Host own-ride exclusion",
                {},
                false
            );

            // ==================================
            // PHASE 10: COMMUNITY SEPARATION
            // ==================================

            console.log(
                "\n--- Phase 10: Faculty community separation ---"
            );

            await switchAccount(accounts[1]);

            const facultyDefaultPaths =
                await waitForDefaultRides();

            assert.ok(
                !facultyDefaultPaths.includes(ridePath),
                "Student ride incorrectly appeared in Faculty default results"
            );

            console.log(
                "PASS: Student ride excluded from Faculty default discovery"
            );

            const commonRidePaths =
                facultyDefaultPaths.filter(
                    path => passengerDefaultPaths.includes(path)
                );

            assert.strictEqual(
                commonRidePaths.length,
                0,
                "Student and Faculty default ride lists overlap"
            );

            console.log(
                "PASS: No shared ride IDs across Student and Faculty communities"
            );

            await check(
                "TC-21.14 Student ride excluded for Faculty",
                {},
                false
            );

            // ==================================
            // PHASE 11: CLEAR FILTERS
            // ==================================

            console.log(
                "\n--- Phase 11: Clear Filters ---"
            );

            const finalPaths = await clearFilters();

            assert.strictEqual(
                (
                    await driver.findElements(
                        NO_RESULTS
                    )
                ).length,
                0
            );

            assert.deepStrictEqual(
                finalPaths,
                facultyDefaultPaths,
                "Faculty default ride list was not restored"
            );

            assert.ok(
                !finalPaths.includes(ridePath),
                "Community separation failed after clearing filters"
            );

            completed++;

            console.log(
                "PASS: TC-21.16 Clear Filters reset the form and restored default rides"
            );

            // ==================================
            // FINAL SUMMARY
            // ==================================

            assert.strictEqual(
                completed,
                19
            );

            console.log(
                "\n--- TC-21 Final Summary ---"
            );

            console.log(
                `Total scenarios completed: ${completed}/19`
            );

            console.log(
                "PASS: Positive combined search filters"
            );

            console.log(
                "PASS: Minimum seat boundary conditions"
            );

            console.log(
                "PASS: Vehicle filter exclusion"
            );

            console.log(
                "PASS: Route and date filtering"
            );

            console.log(
                "PASS: Matching departure time filtering"
            );

            console.log(
                "PASS: Non-matching departure time filtering"
            );

            console.log(
                "PASS: All filters applied together"
            );

            console.log(
                "PASS: No matching rides handling"
            );

            console.log(
                "PASS: Exact ride navigation"
            );

            console.log(
                "PASS: Host own-ride exclusion"
            );

            console.log(
                "PASS: Student-Faculty community separation"
            );

            console.log(
                "PASS: Default discovery community separation"
            );

            console.log(
                "PASS: Clear Filters functionality"
            );

            console.log(
                "No ride or request data modified"
            );

            console.log(
                "TC-21 completed successfully"
            );
        }
    );
});