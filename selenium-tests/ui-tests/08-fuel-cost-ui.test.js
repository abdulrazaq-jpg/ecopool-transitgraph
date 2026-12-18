require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const {
    Builder,
    By,
    Key,
    until,
    error
} = require("selenium-webdriver");

const assert = require("assert");

const BASE_URL = (process.env.BASE_URL || "").replace(/\/+$/, "");
const RIDE_ID = process.env.TEST_RIDE_ID;
const WAIT = 60000;

const HOST = {
    id: process.env.HOST_STUDENT_ID,
    password: process.env.HOST_STUDENT_PASSWORD
};

const PASSENGER = {
    id: process.env.REG_STUDENT_ID,
    password: process.env.REG_STUDENT_PASSWORD
};

let driver;

// ==========================================
// LOCATORS
// ==========================================

const SOURCE = By.name("source");
const DESTINATION = By.name("destination");
const VEHICLE = By.name("vehicle");
const VEHICLE_TYPE = By.name("vehicleType");
const FUEL_TYPE = By.name("fuelType");
const MILEAGE = By.name("vehicleMileage");
const FUEL_COST = By.name("fuelCostEstimate");

const BREAKDOWN = By.xpath(
    "//div[./p[normalize-space()='Approximate Fuel Cost Breakdown']]"
);

const PUBLISHED_CARDS = By.xpath(
    "//main//div[contains(@class,'rounded-xl') and contains(@class,'p-6') and .//button[normalize-space()='Manage Requests']]"
);

const PASSENGER_CARDS = By.xpath(
    "//main//div[contains(@class,'rounded-xl') and contains(@class,'p-6') and .//p[normalize-space()='RIDE HOST']]"
);

const HOST_REQUEST_CARDS = By.xpath(
    "//main//div[contains(@class,'rounded-xl') and contains(@class,'p-6') and .//p[normalize-space()='REQUESTED RIDE']]"
);

// ==========================================
// GENERAL HELPERS
// ==========================================

function normalize(value) {
    return String(value)
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function xpathLiteral(value) {
    value = String(value);

    if (!value.includes("'")) {
        return `'${value}'`;
    }

    if (!value.includes('"')) {
        return `"${value}"`;
    }

    return "concat(" +
        value.split("'")
            .map(part => `'${part}'`)
            .join(`, "'", `) +
        ")";
}

function textLocator(text) {
    return By.xpath(
        `//*[normalize-space(.)=${xpathLiteral(text)}]`
    );
}

function buttonLocator(text) {
    return By.xpath(
        `//button[normalize-space(.)=${xpathLiteral(text)}]`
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

async function isVisible(locator) {
    try {
        const elements = await driver.findElements(locator);

        for (const element of elements) {
            if (await element.isDisplayed()) {
                return true;
            }
        }

        return false;

    } catch (err) {
        if (err instanceof error.StaleElementReferenceError) {
            return false;
        }

        throw err;
    }
}

async function verifyText(text) {
    await visible(textLocator(text));
    console.log(`Verified: ${text}`);
}

async function scroll(element) {
    await driver.executeScript(
        "arguments[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});",
        element
    );

    await driver.sleep(400);
}

async function clickElement(element) {
    await driver.wait(
        until.elementIsEnabled(element),
        WAIT
    );

    await scroll(element);
    await element.click();
}

async function click(locator) {
    await clickElement(await visible(locator));
}

async function fill(locator, value) {
    const element = await visible(locator);

    await scroll(element);

    await element.sendKeys(
        Key.chord(Key.CONTROL, "a"),
        Key.BACK_SPACE
    );

    if (value !== "") {
        await element.sendKeys(String(value));
    }

    assert.strictEqual(
        await element.getAttribute("value"),
        String(value)
    );
}

async function valueOf(locator) {
    return await (await visible(locator))
        .getAttribute("value");
}

async function selectOption(locator, value) {
    const select = await visible(locator);

    await scroll(select);

    const option = await select.findElement(
        By.css(`option[value="${value}"]`)
    );

    await option.click();

    assert.strictEqual(
        await select.getAttribute("value"),
        value
    );
}

async function verifyPath(path) {
    await driver.wait(async () => {
        const url = await driver.getCurrentUrl();
        return new URL(url).pathname === path;
    }, WAIT, `Expected path: ${path}`);
}

async function validity(locator) {
    const element = await visible(locator);

    return await driver.executeScript(
        "return arguments[0].validity.valid;",
        element
    );
}

// ==========================================
// NUMBER AND MONEY HELPERS
// ==========================================

function parseNumber(text) {
    const match = String(text)
        .replace(/,/g, "")
        .match(/-?\d+(?:\.\d+)?/);

    assert.ok(
        match,
        `No numerical value found: ${text}`
    );

    const number = Number(match[0]);

    assert.ok(
        Number.isFinite(number),
        `Invalid numerical value: ${text}`
    );

    return number;
}

function parseMoney(text) {
    const match = String(text)
        .replace(/,/g, "")
        .match(/₹\s*(-?\d+(?:\.\d+)?)/);

    assert.ok(
        match,
        `Invalid currency value: ${text}`
    );

    return Number(match[1]);
}

function approximatelyEqual(
    actual,
    expected,
    tolerance,
    message
) {
    assert.ok(
        Number.isFinite(actual) &&
        Number.isFinite(expected) &&
        Math.abs(actual - expected) <= tolerance,
        `${message}: expected ${expected.toFixed(2)}, actual ${actual.toFixed(2)}, tolerance ${tolerance.toFixed(2)}`
    );
}

function parseSeats(text) {
    const match = String(text).match(
        /^(\d+)\s*\/\s*(\d+)$/
    );

    assert.ok(
        match,
        `Invalid seat display: ${text}`
    );

    return {
        availableSeats: Number(match[1]),
        totalSeats: Number(match[2])
    };
}

// ==========================================
// FUEL CALCULATION VALIDATION
// ==========================================

function verifyFuelFormula(data) {
    assert.ok(
        data.distance > 0,
        "Route distance must be positive"
    );

    assert.ok(
        data.mileage > 0,
        "Mileage must be positive"
    );

    assert.ok(
        data.price > 0,
        "Fuel price must be positive"
    );

    assert.ok(
        data.total > 0,
        "Total fuel cost must be positive"
    );

    const consumption =
        data.distance / data.mileage;

    const expected =
        consumption * data.price;

    // Account for displayed numerical precision.

    const minimum =
        Math.max(0, data.distance - 0.005) /
        (data.mileage + 0.05) *
        Math.max(0, data.price - 0.005);

    const maximum =
        (data.distance + 0.005) /
        Math.max(0.001, data.mileage - 0.05) *
        (data.price + 0.005);

    const tolerance = Math.max(
        0.02,
        expected - minimum,
        maximum - expected
    ) + 0.01;

    console.log(`Route distance: ${data.distance} km`);
    console.log(`Mileage: ${data.mileage} km/L`);
    console.log(`Fuel price: ₹${data.price}/L`);

    console.log(
        `Calculated consumption: ${consumption.toFixed(4)} L`
    );

    console.log(
        `Expected total: ₹${expected.toFixed(2)}`
    );

    console.log(
        `Displayed total: ₹${data.total.toFixed(2)}`
    );

    approximatelyEqual(
        data.total,
        expected,
        tolerance,
        "Fuel cost formula mismatch"
    );

    console.log("PASS: Fuel cost calculation");
}

function verifyDistribution(data, accepted) {
    const people = accepted + 1;
    const expected = data.total / people;

    console.log(`Accepted passengers: ${accepted}`);
    console.log(`People sharing cost: ${people}`);

    console.log(
        `Expected individual cost: ₹${expected.toFixed(2)}`
    );

    console.log(
        `Displayed individual cost: ₹${data.perPerson.toFixed(2)}`
    );

    approximatelyEqual(
        data.perPerson,
        expected,
        0.02,
        "Individual contribution mismatch"
    );

    console.log("PASS: Equal fuel cost distribution");
}

// ==========================================
// BROWSER AND LOGIN
// ==========================================

async function closeBrowser() {
    if (driver) {
        await driver.quit();
        driver = null;
    }
}

async function login(account, label) {
    await closeBrowser();

    driver = await new Builder()
        .forBrowser("chrome")
        .build();

    await driver.manage().window().maximize();

    await driver.get(`${BASE_URL}/login`);

    await fill(
        By.id("institutionalId"),
        account.id
    );

    await fill(
        By.id("password"),
        account.password
    );

    await click(
        By.css('form button[type="submit"]')
    );

    await verifyPath("/student-dashboard");

    console.log(`${label} login successful`);
}

// ==========================================
// CREATE RIDE HELPERS
// ==========================================

async function openCreateRide() {
    await driver.get(`${BASE_URL}/create-ride`);

    await verifyPath("/create-ride");

    await verifyText("Create a Ride");
    await verifyText("Cost Details");

    await verifyText(
        "Approximate Fuel Cost Breakdown"
    );

    await visible(FUEL_COST);

    await visible(
        buttonLocator("Estimate Fuel Cost")
    );

    // Allow mileage configuration loading.

    await driver.sleep(1500);

    await driver.wait(async () => {
        const mileageInput = await visible(MILEAGE);

        const placeholder =
            await mileageInput.getAttribute("placeholder");

        return (
            placeholder !== null &&
            placeholder !== "Loading default..."
        );
    }, WAIT, "Default mileage configuration did not finish loading");

    await driver.sleep(1500);

    console.log(
        "PASS: Mileage configuration loading completed"
    );
}

// ==========================================
// DEFAULT MILEAGE VALIDATION
// ==========================================

async function waitForDefaultMileage(type) {
    const locator = By.xpath(
        `//p[starts-with(normalize-space(.),'Default for ${type}:')]`
    );

    const element = await visible(locator);

    const expected = parseNumber(
        await element.getText()
    );

    assert.ok(
        expected > 0,
        "Default mileage must be positive"
    );

    console.log(
        `Configured default mileage: ${expected} km/L`
    );

    console.log(
        `Initial mileage input: "${await valueOf(MILEAGE)}"`
    );

    try {
        await driver.wait(async () => {
            const rawValue = await valueOf(MILEAGE);

            return (
                rawValue.trim() !== "" &&
                Number(rawValue) === expected
            );
        }, 5000);

    } catch (err) {
        if (!(err instanceof error.TimeoutError)) {
            throw err;
        }

        assert.fail(
            `Default mileage population failed. ` +
            `Expected ${expected}, ` +
            `actual "${await valueOf(MILEAGE)}"`
        );
    }

    console.log(
        `PASS: ${type} default mileage ${expected} km/L`
    );

    return expected;
}

// ==========================================
// FUEL BREAKDOWN HELPERS
// ==========================================

async function breakdownValue(label) {
    const section = await visible(BREAKDOWN);

    const element = await section.findElement(
        By.xpath(
            `.//p[starts-with(normalize-space(.),'${label}')]/strong`
        )
    );

    return (await element.getText()).trim();
}

async function waitForEstimateIdle() {
    await driver.wait(async () => {
        try {
            const elements = await driver.findElements(
                buttonLocator("Estimate Fuel Cost")
            );

            for (const element of elements) {
                if (
                    await element.isDisplayed() &&
                    await element.isEnabled()
                ) {
                    return true;
                }
            }

            return false;

        } catch (err) {
            if (err instanceof error.StaleElementReferenceError) {
                return false;
            }

            throw err;
        }
    }, WAIT, "Fuel estimation did not finish");
}

async function verifyEstimateError(message) {
    await waitForEstimateIdle();

    await click(
        buttonLocator("Estimate Fuel Cost")
    );

    await verifyText(message);

    console.log(`PASS: ${message}`);
}

async function readEstimate() {
    return {
        vehicleType: await breakdownValue(
            "Vehicle Type:"
        ),

        fuelType: await breakdownValue(
            "Fuel Type:"
        ),

        mileage: parseNumber(
            await breakdownValue("Mileage Used:")
        ),

        distance: parseNumber(
            await breakdownValue("Route Distance:")
        ),

        price: parseMoney(
            await breakdownValue("Fuel Price:")
        ),

        total: parseMoney(
            await breakdownValue(
                "Approx. Total Fuel Cost:"
            )
        ),

        perPerson: parseMoney(
            await breakdownValue(
                "Approx. Cost Per Person (driver included):"
            )
        )
    };
}

async function estimateFuel(
    expectedVehicleType,
    expectedFuelType,
    expectedMileage
) {
    // Blur mileage input before estimating.

    await click(
        By.xpath(
            "//h3[normalize-space()='Cost Details']"
        )
    );

    await driver.sleep(500);

    await waitForEstimateIdle();

    await click(
        buttonLocator("Estimate Fuel Cost")
    );

    await driver.sleep(500);

    await waitForEstimateIdle();

    const data = await driver.wait(async () => {
        try {
            const section = await visible(BREAKDOWN);

            const errors = await section.findElements(
                By.css("p.text-red-600")
            );

            for (const element of errors) {
                if (await element.isDisplayed()) {
                    assert.fail(
                        `Fuel estimation error: ${await element.getText()}`
                    );
                }
            }

            const mileageFields =
                await section.findElements(
                    By.xpath(
                        ".//p[starts-with(normalize-space(.),'Mileage Used:')]/strong"
                    )
                );

            if (mileageFields.length === 0) {
                return false;
            }

            const result = await readEstimate();

            return (
                result.vehicleType === expectedVehicleType &&
                result.fuelType === expectedFuelType &&
                (
                    expectedMileage === null ||
                    Math.abs(
                        result.mileage - expectedMileage
                    ) < 0.001
                )
            ) ? result : false;

        } catch (err) {
            if (
                err instanceof error.StaleElementReferenceError ||
                err instanceof error.NoSuchElementError
            ) {
                return false;
            }

            throw err;
        }
    }, WAIT, "Expected fuel estimate was not displayed");

    verifyFuelFormula(data);

    // New unpublished ride has no accepted passengers.

    verifyDistribution(data, 0);

    const inputValue = Number(
        await valueOf(FUEL_COST)
    );

    approximatelyEqual(
        inputValue,
        data.total,
        0.01,
        "Estimated cost input mismatch"
    );

    console.log(
        "PASS: Estimated cost input matches breakdown"
    );

    return data;
}

// ==========================================
// RIDE DETAILS HELPERS
// ==========================================

async function openRide() {
    await driver.get(`${BASE_URL}/ride/${RIDE_ID}`);

    await verifyPath(`/ride/${RIDE_ID}`);

    await driver.wait(async () => {
        return (
            await isVisible(textLocator("Ride Details")) ||
            await isVisible(textLocator("Ride Not Found"))
        );
    }, WAIT);

    assert.ok(
        await isVisible(textLocator("Ride Details")),
        "Controlled ride is unavailable"
    );
}

async function fieldValue(label) {
    const element = await visible(
        By.xpath(
            `//main//p[normalize-space(.)='${label}']/following-sibling::*[1]`
        )
    );

    return (await element.getText()).trim();
}

async function readRideCosts() {
    const distance = parseNumber(
        await fieldValue("Route Distance")
    );

    const mileage = parseNumber(
        await fieldValue("Vehicle Mileage")
    );

    const total = parseMoney(
        await fieldValue(
            "Approximate Total Fuel Cost"
        )
    );

    const perPerson = parseMoney(
        await fieldValue(
            "Approximate Cost Per Person"
        )
    );

    const priceElement = await visible(
        By.xpath(
            "//p[starts-with(normalize-space(.),'Approximate estimate shared equally among the driver and accepted passengers')]"
        )
    );

    const price = parseMoney(
        await priceElement.getText()
    );

    const seats = parseSeats(
        await fieldValue("Available Seats")
    );

    return {
        distance,
        mileage,
        price,
        total,
        perPerson,
        availableSeats: seats.availableSeats,
        totalSeats: seats.totalSeats
    };
}

async function getRideIdentity() {
    const host = await visible(
        By.xpath(
            "//section[.//h2[normalize-space()='Ride Host Information']]//h3"
        )
    );

    return {
        source: await fieldValue("Starting Point"),
        destination: await fieldValue("Destination"),
        date: await fieldValue("Travel Date"),
        time: await fieldValue("Departure Time"),
        host: await host.getText()
    };
}

// ==========================================
// DATE AND TIME NORMALIZATION
// ==========================================

function dateKey(value) {
    const months = {
        jan: "01",
        feb: "02",
        mar: "03",
        apr: "04",
        may: "05",
        jun: "06",
        jul: "07",
        aug: "08",
        sep: "09",
        oct: "10",
        nov: "11",
        dec: "12"
    };

    const match = normalize(value).match(
        /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/
    );

    assert.ok(
        match,
        `Unrecognized date: ${value}`
    );

    const month =
        months[match[2].substring(0, 3)];

    assert.ok(
        month,
        `Invalid month: ${value}`
    );

    return `${match[3]}-${month}-${match[1].padStart(2, "0")}`;
}

function timeKey(value) {
    const match = normalize(value).match(
        /^(\d{1,2}):(\d{2})\s*(am|pm)?$/
    );

    assert.ok(
        match,
        `Unrecognized time: ${value}`
    );

    let hour = Number(match[1]);

    if (match[3]) {
        hour %= 12;

        if (match[3] === "pm") {
            hour += 12;
        }
    }

    return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

function verifyFutureDeparture(ride) {
    const departure = new Date(
        `${dateKey(ride.date)}T${timeKey(ride.time)}:00+05:30`
    );

    assert.ok(
        Number.isFinite(departure.getTime()),
        "Invalid controlled ride departure"
    );

    assert.ok(
        departure.getTime() > Date.now(),
        "Controlled ride has already departed"
    );

    console.log("PASS: Controlled ride departure is in the future");
}

// ==========================================
// CARD HELPERS
// ==========================================

async function cardField(card, label) {
    const element = await card.findElement(
        By.xpath(
            `.//p[normalize-space(.)='${label}']/following-sibling::*[1]`
        )
    );

    return (await element.getText()).trim();
}

async function matchesRide(card, ride, timeLabel) {
    return (
        normalize(
            await cardField(card, "FROM")
        ) === normalize(ride.source) &&

        normalize(
            await cardField(card, "TO")
        ) === normalize(ride.destination) &&

        dateKey(
            await cardField(card, "Travel Date")
        ) === dateKey(ride.date) &&

        timeKey(
            await cardField(card, timeLabel)
        ) === timeKey(ride.time)
    );
}

async function findRideCard(
    locator,
    ride,
    timeLabel,
    verifyHost = false
) {
    await visible(locator);

    const cards = await driver.findElements(locator);
    const matches = [];

    for (const card of cards) {
        if (!(await matchesRide(card, ride, timeLabel))) {
            continue;
        }

        if (verifyHost) {
            const host = await card
                .findElement(By.tagName("h3"))
                .getText();

            if (normalize(host) !== normalize(ride.host)) {
                continue;
            }
        }

        matches.push(card);
    }

    assert.strictEqual(
        matches.length,
        1,
        "Controlled ride card missing or ambiguous"
    );

    return matches[0];
}

async function cardButton(card, text) {
    return await card.findElement(
        By.xpath(
            `.//button[normalize-space(.)=${xpathLiteral(text)}]`
        )
    );
}

async function cardStatus(card) {
    const badge = await card.findElement(
        By.xpath(
            ".//span[" +
            "normalize-space()='ACCEPTED' or " +
            "normalize-space()='REJECTED' or " +
            "normalize-space()='CANCELLED' or " +
            "normalize-space()='PENDING']"
        )
    );

    assert.ok(await badge.isDisplayed());

    return (await badge.getText()).trim();
}

async function compareCosts(actual, expected, label) {
    approximatelyEqual(
        actual.total,
        expected.total,
        0.01,
        `${label} total fuel cost`
    );

    approximatelyEqual(
        actual.perPerson,
        expected.perPerson,
        0.01,
        `${label} individual contribution`
    );

    console.log(
        `PASS: ${label} fuel costs match`
    );
}

function compareSeats(actual, expected, label) {
    assert.strictEqual(
        actual.availableSeats,
        expected.availableSeats,
        `${label}: available seats mismatch`
    );

    assert.strictEqual(
        actual.totalSeats,
        expected.totalSeats,
        `${label}: total seats mismatch`
    );

    console.log(
        `PASS: ${label} seats ${actual.availableSeats}/${actual.totalSeats}`
    );
}

// ==========================================
// HOST PUBLISHED RIDE COSTS
// ==========================================

async function verifyPublishedCosts(ride, expected) {
    await driver.get(
        `${BASE_URL}/my-published-rides`
    );

    await verifyText("My Published Rides");

    const card = await findRideCard(
        PUBLISHED_CARDS,
        ride,
        "Departure"
    );

    const seats = parseSeats(
        await cardField(card, "Available Seats")
    );

    compareSeats(
        seats,
        expected,
        "My Published Rides"
    );

    const total = parseMoney(
        await cardField(card, "Approx. Fuel Cost")
    );

    const perPersonElement = await card.findElement(
        By.xpath(
            ".//p[contains(normalize-space(.),'/ person')]"
        )
    );

    const perPerson = parseMoney(
        await perPersonElement.getText()
    );

    await compareCosts(
        { total, perPerson },
        expected,
        "My Published Rides"
    );

    const mileage = parseNumber(
        await cardField(card, "Mileage Used")
    );

    const distance = parseNumber(
        await cardField(card, "Route Distance")
    );

    assert.strictEqual(
        mileage,
        expected.mileage
    );

    assert.strictEqual(
        distance,
        expected.distance
    );

    await clickElement(
        await cardButton(card, "View Ride →")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    console.log(
        "PASS: Published card belongs to controlled ride"
    );
}

// ==========================================
// HOST REQUEST COUNTS AND STATUSES
// ==========================================

async function verifyHostRequestCounts(
    ride,
    expectedAccepted = 1,
    previousRequests = null
) {
    await driver.get(
        `${BASE_URL}/my-published-rides`
    );

    await verifyText("My Published Rides");

    let card = await findRideCard(
        PUBLISHED_CARDS,
        ride,
        "Departure"
    );

    // Confirm exact ride before opening request management.

    await clickElement(
        await cardButton(card, "View Ride →")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    await driver.get(
        `${BASE_URL}/my-published-rides`
    );

    await verifyText("My Published Rides");

    card = await findRideCard(
        PUBLISHED_CARDS,
        ride,
        "Departure"
    );

    await clickElement(
        await cardButton(card, "Manage Requests")
    );

    await verifyPath("/ride-requests");
    await verifyText("Manage Ride Requests");

    const acceptedElement = await visible(
        By.xpath(
            "//p[normalize-space()='Accepted Requests']/following-sibling::h2[1]"
        )
    );

    const pendingElement = await visible(
        By.xpath(
            "//p[normalize-space()='Pending Requests']/following-sibling::h2[1]"
        )
    );

    const totalElement = await visible(
        By.xpath(
            "//p[normalize-space()='Total Requests']/following-sibling::h2[1]"
        )
    );

    const rejectedElement = await visible(
        By.xpath(
            "//span[contains(normalize-space(.),' rejected')]"
        )
    );

    const accepted = Number(
        await acceptedElement.getText()
    );

    const pending = Number(
        await pendingElement.getText()
    );

    const total = Number(
        await totalElement.getText()
    );

    const rejected = parseNumber(
        await rejectedElement.getText()
    );

    console.log(`Total requests: ${total}`);
    console.log(`Accepted requests: ${accepted}`);
    console.log(`Pending requests: ${pending}`);
    console.log(`Rejected requests: ${rejected}`);

    assert.strictEqual(
        accepted,
        expectedAccepted,
        "Incorrect accepted passenger count"
    );

    assert.strictEqual(
        rejected,
        1,
        "Rejected passenger count changed"
    );

    assert.strictEqual(
        pending,
        0,
        "Unexpected pending requests"
    );

    assert.strictEqual(
        total,
        2,
        "Request history count changed"
    );

    await visible(HOST_REQUEST_CARDS);

    const cards = await driver.findElements(
        HOST_REQUEST_CARDS
    );

    assert.strictEqual(
        cards.length,
        2,
        "Expected two controlled request cards"
    );

    const requests = [];

    for (const requestCard of cards) {
        assert.ok(
            await matchesRide(
                requestCard,
                ride,
                "Departure"
            ),
            "Host request belongs to an unexpected ride"
        );

        const passenger = (
            await requestCard
                .findElement(By.tagName("h3"))
                .getText()
        ).trim();

        assert.ok(
            passenger,
            "Passenger name missing"
        );

        const status = await cardStatus(requestCard);

        requests.push({
            passenger,
            status
        });

        console.log(
            `Host request: ${passenger} | ${status}`
        );
    }

    const statuses = requests
        .map(item => item.status)
        .sort();

    const expectedStatuses =
        expectedAccepted === 1
            ? ["ACCEPTED", "REJECTED"]
            : ["CANCELLED", "REJECTED"];

    assert.deepStrictEqual(
        statuses,
        expectedStatuses.sort(),
        "Unexpected host-side request statuses"
    );

    // Verify that the same accepted passenger was cancelled
    // and the rejected passenger remained rejected.

    if (previousRequests) {
        for (const previous of previousRequests) {
            const expectedStatus =
                previous.status === "ACCEPTED"
                    ? "CANCELLED"
                    : previous.status;

            const matches = requests.filter(
                current =>
                    normalize(current.passenger) ===
                    normalize(previous.passenger) &&
                    current.status === expectedStatus
            );

            assert.strictEqual(
                matches.length,
                1,
                `Incorrect updated status for ${previous.passenger}`
            );
        }

        console.log(
            "PASS: Original passenger statuses updated correctly"
        );
    }

    console.log(
        `PASS: Host request statuses: ${statuses.join(", ")}`
    );

    return {
        accepted,
        pending,
        rejected,
        total,
        requests
    };
}

// ==========================================
// PASSENGER REQUEST HISTORY
// ==========================================

async function openPassengerRequestCard(ride) {
    await driver.get(
        `${BASE_URL}/my-ride-requests`
    );

    await verifyPath("/my-ride-requests");
    await verifyText("My Ride Requests");

    await driver.wait(async () => {
        return !(await isVisible(
            textLocator("Loading your ride requests...")
        ));
    }, WAIT);

    return await findRideCard(
        PASSENGER_CARDS,
        ride,
        "Departure Time",
        true
    );
}

async function verifyPassengerCosts(ride, expected) {
    const card = await openPassengerRequestCard(ride);

    assert.strictEqual(
        await cardStatus(card),
        "ACCEPTED",
        "Accepted request status missing"
    );

    const totalElement = await card.findElement(
        By.xpath(
            ".//span[normalize-space()='Approx. Total Fuel Cost']/following-sibling::span[1]"
        )
    );

    const perPersonElement = await card.findElement(
        By.xpath(
            ".//span[normalize-space()='Approx. Cost Per Person']/following-sibling::span[1]"
        )
    );

    const total = parseMoney(
        await totalElement.getText()
    );

    const perPerson = parseMoney(
        await perPersonElement.getText()
    );

    await compareCosts(
        { total, perPerson },
        expected,
        "My Ride Requests"
    );

    await clickElement(
        await cardButton(card, "View Ride")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    console.log(
        "PASS: Passenger request belongs to controlled ride"
    );
}

// ==========================================
// VERIFY CANCELLED REQUEST
// ==========================================

async function verifyCancelledRequest(ride) {
    const card = await openPassengerRequestCard(ride);

    assert.strictEqual(
        await cardStatus(card),
        "CANCELLED",
        "Cancelled request status missing"
    );

    const cancelButtons = await card.findElements(
        By.xpath(
            ".//button[normalize-space()='Cancel Request']"
        )
    );

    assert.strictEqual(
        cancelButtons.length,
        0,
        "Cancelled request can still be cancelled"
    );

    await clickElement(
        await cardButton(card, "View Ride")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    console.log(
        "PASS: Cancelled request belongs to controlled ride"
    );

    console.log(
        "PASS: CANCELLED status persists in request history"
    );

    console.log(
        "PASS: Cancel Request button removed"
    );
}

// ==========================================
// ACTUAL REQUEST CANCELLATION
// ==========================================

async function cancelAcceptedRequest(ride) {
    console.log(
        "\n--- Cancel accepted passenger request ---"
    );

    await openRide();

    assert.ok(
        await isVisible(textLocator("Available Ride")),
        "Controlled ride is no longer active"
    );

    verifyFutureDeparture(ride);

    let card = await openPassengerRequestCard(ride);

    assert.strictEqual(
        await cardStatus(card),
        "ACCEPTED",
        "Request must be ACCEPTED before cancellation"
    );

    // Confirm exact controlled ride ID.

    await clickElement(
        await cardButton(card, "View Ride")
    );

    await verifyPath(`/ride/${RIDE_ID}`);
    await verifyText("Ride Details");

    console.log(
        "PASS: Exact controlled ride verified before cancellation"
    );

    card = await openPassengerRequestCard(ride);

    // First dismiss the cancellation confirmation.

    await clickElement(
        await cardButton(card, "Cancel Request")
    );

    let confirmation = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    assert.strictEqual(
        await confirmation.getText(),
        "Are you sure you want to cancel this ride request?"
    );

    await confirmation.dismiss();

    card = await openPassengerRequestCard(ride);

    assert.strictEqual(
        await cardStatus(card),
        "ACCEPTED"
    );

    console.log(
        "PASS: Dismissing confirmation preserves accepted request"
    );

    // Perform actual cancellation.

    console.log(
        "ACTION: Confirming cancellation of Passenger A"
    );

    await clickElement(
        await cardButton(card, "Cancel Request")
    );

    confirmation = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    assert.strictEqual(
        await confirmation.getText(),
        "Are you sure you want to cancel this ride request?"
    );

    await confirmation.accept();

    const resultAlert = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    const message = await resultAlert.getText();

    await resultAlert.accept();

    console.log(
        `Cancellation response: ${message}`
    );

    // The frontend may display the backend message
    // or its own fallback success message.

    assert.ok(
        /cancel(?:led|ed)\s+successfully/i.test(message),
        `Unexpected cancellation response: ${message}`
    );

    console.log(
        "PASS: Cancellation success message"
    );

    console.log(
        "STATE CHANGE: Passenger A cancellation submitted successfully"
    );

    // Wait for the controlled request to become CANCELLED.

    await driver.wait(async () => {
        try {
            const cards = await driver.findElements(
                PASSENGER_CARDS
            );

            for (const requestCard of cards) {
                if (!(await matchesRide(
                    requestCard,
                    ride,
                    "Departure Time"
                ))) {
                    continue;
                }

                const host = await requestCard
                    .findElement(By.tagName("h3"))
                    .getText();

                if (
                    normalize(host) !==
                    normalize(ride.host)
                ) {
                    continue;
                }

                if (
                    await cardStatus(requestCard) ===
                    "CANCELLED"
                ) {
                    return true;
                }
            }

            return false;

        } catch (err) {
            if (
                err instanceof error.StaleElementReferenceError ||
                err instanceof error.NoSuchElementError
            ) {
                return false;
            }

            throw err;
        }
    }, WAIT, "Request status did not change to CANCELLED");

    console.log(
        "PASS: Request status changed from ACCEPTED to CANCELLED"
    );

    await verifyCancelledRequest(ride);
}

// ==========================================
// FUEL COST RECALCULATION
// ==========================================

function verifyRecalculatedCosts(before, after) {
    assert.strictEqual(
        after.totalSeats,
        before.totalSeats,
        "Total seat capacity changed"
    );

    assert.strictEqual(
        after.availableSeats,
        before.availableSeats + 1,
        "Cancelled passenger seat was not restored"
    );

    assert.strictEqual(
        after.availableSeats,
        after.totalSeats,
        "Expected all passenger seats to be available"
    );

    assert.strictEqual(
        after.distance,
        before.distance,
        "Route distance changed"
    );

    assert.strictEqual(
        after.mileage,
        before.mileage,
        "Vehicle mileage changed"
    );

    approximatelyEqual(
        after.price,
        before.price,
        0.01,
        "Fuel price changed"
    );

    approximatelyEqual(
        after.total,
        before.total,
        0.01,
        "Total fuel cost changed after cancellation"
    );

    verifyFuelFormula(after);
    verifyDistribution(after, 0);

    assert.ok(
        after.perPerson > before.perPerson,
        "Individual contribution did not increase"
    );

    console.log(
        `Seats before: ${before.availableSeats}/${before.totalSeats}`
    );

    console.log(
        `Seats after: ${after.availableSeats}/${after.totalSeats}`
    );

    console.log(
        `Total cost before: ₹${before.total.toFixed(2)}`
    );

    console.log(
        `Total cost after: ₹${after.total.toFixed(2)}`
    );

    console.log(
        `Individual cost before: ₹${before.perPerson.toFixed(2)}`
    );

    console.log(
        `Individual cost after: ₹${after.perPerson.toFixed(2)}`
    );

    console.log("PASS: Cancelled passenger seat restored");
    console.log("PASS: Total fuel cost unchanged");
    console.log("PASS: Individual fuel contribution recalculated");
    console.log("PASS: Host now bears the entire fuel cost");
}

// ==========================================
// TEST SUITE
// ==========================================

describe("EcoPool - Fuel Cost UI Testing", function () {

    this.timeout(600000);

    before(function () {
        assert.ok(
            BASE_URL,
            "BASE_URL missing"
        );

        assert.ok(
            RIDE_ID &&
            /^[a-f0-9]{24}$/i.test(RIDE_ID),
            "TEST_RIDE_ID missing or invalid"
        );

        assert.ok(
            HOST.id && HOST.password,
            "Host credentials missing"
        );

        assert.ok(
            PASSENGER.id && PASSENGER.password,
            "Passenger credentials missing"
        );

        console.log(
            "Environment configuration verified"
        );

        console.log(
            `Controlled ride: ${RIDE_ID}`
        );
    });

    afterEach(async function () {
        await closeBrowser();
    });

    // ======================================
    // TC-27 — FUEL COST ESTIMATION
    // ======================================

    it(
        "TC-27: Should validate fuel estimation inputs and calculate approximate fuel cost correctly",
        async function () {

            await login(HOST, "Host");

            await openCreateRide();

            // Empty required inputs.

            await verifyEstimateError(
                "Please enter starting point, destination, vehicle type, and fuel type first."
            );

            // Default Car mileage.

            console.log(
                "\n--- Car default mileage ---"
            );

            await selectOption(VEHICLE, "Car");

            assert.strictEqual(
                await valueOf(VEHICLE_TYPE),
                "Four-wheeler"
            );

            console.log(
                "PASS: Car selected Four-wheeler"
            );

            const carDefault =
                await waitForDefaultMileage(
                    "Four-wheeler"
                );

            // Default Bike mileage.

            console.log(
                "\n--- Bike default mileage ---"
            );

            await selectOption(VEHICLE, "Bike");

            assert.strictEqual(
                await valueOf(VEHICLE_TYPE),
                "Two-wheeler"
            );

            console.log(
                "PASS: Bike selected Two-wheeler"
            );

            await waitForDefaultMileage(
                "Two-wheeler"
            );

            // Restore Car.

            await selectOption(VEHICLE, "Car");

            await waitForDefaultMileage(
                "Four-wheeler"
            );

            // Mileage validation.

            console.log(
                "\n--- Mileage validation ---"
            );

            for (const invalid of ["-1", "0"]) {
                await fill(MILEAGE, invalid);

                assert.strictEqual(
                    await validity(MILEAGE),
                    false
                );

                console.log(
                    `PASS: Invalid mileage ${invalid}`
                );
            }

            for (const valid of [
                "0.1",
                "15.5",
                "18",
                "36",
                ""
            ]) {
                await fill(MILEAGE, valid);

                assert.strictEqual(
                    await validity(MILEAGE),
                    true
                );

                console.log(
                    `PASS: Valid mileage ${valid || "(empty)"}`
                );
            }

            await fill(MILEAGE, "18");

            // Identical route validation.

            console.log(
                "\n--- Identical route validation ---"
            );

            await fill(SOURCE, "Hubli");
            await fill(DESTINATION, "Hubli");

            await verifyEstimateError(
                "Starting point and destination cannot be the same."
            );

            // Valid route.

            await fill(
                DESTINATION,
                "KLE Technological University"
            );

            await selectOption(FUEL_TYPE, "Petrol");

            await waitForEstimateIdle();

            // Negative mileage.

            await fill(MILEAGE, "-1");

            await verifyEstimateError(
                "Vehicle mileage must be a positive number."
            );

            // Zero mileage.

            await fill(MILEAGE, "0");

            await verifyEstimateError(
                "Vehicle mileage must be a positive number."
            );

            // Petrol estimate at 18 km/L.

            console.log(
                "\n--- Petrol estimate: 18 km/L ---"
            );

            await fill(MILEAGE, "18");

            const petrol18 = await estimateFuel(
                "Four-wheeler",
                "Petrol",
                18
            );

            // Higher mileage.

            console.log(
                "\n--- Petrol estimate: 36 km/L ---"
            );

            await fill(MILEAGE, "36");

            const petrol36 = await estimateFuel(
                "Four-wheeler",
                "Petrol",
                36
            );

            if (
                Math.abs(
                    petrol18.distance -
                    petrol36.distance
                ) <= 0.01 &&

                Math.abs(
                    petrol18.price -
                    petrol36.price
                ) <= 0.01
            ) {
                assert.ok(
                    petrol36.total < petrol18.total,
                    "Higher mileage should reduce fuel cost"
                );

                approximatelyEqual(
                    petrol36.total,
                    petrol18.total / 2,
                    0.15,
                    "Doubling mileage should approximately halve fuel cost"
                );

                console.log(
                    "PASS: Higher mileage reduced fuel cost"
                );

            } else {
                assert.fail(
                    "Route distance or fuel price changed during mileage comparison; repeat with stable inputs"
                );
            }

            // Decimal mileage.

            console.log(
                "\n--- Petrol estimate: 15.5 km/L ---"
            );

            await fill(MILEAGE, "15.5");

            await estimateFuel(
                "Four-wheeler",
                "Petrol",
                15.5
            );

            // Diesel estimate.

            console.log(
                "\n--- Diesel estimate ---"
            );

            await selectOption(FUEL_TYPE, "Diesel");

            await waitForEstimateIdle();

            await estimateFuel(
                "Four-wheeler",
                "Diesel",
                15.5
            );

            // Empty mileage fallback.

            console.log(
                "\n--- Default mileage fallback ---"
            );

            await fill(MILEAGE, "");

            const fallback = await estimateFuel(
                "Four-wheeler",
                "Diesel",
                carDefault
            );

            assert.strictEqual(
                fallback.mileage,
                carDefault,
                "Incorrect default mileage fallback"
            );

            assert.strictEqual(
                Number(await valueOf(MILEAGE)),
                fallback.mileage
            );

            console.log(
                "PASS: Default mileage fallback"
            );

            // Bike estimation.

            console.log(
                "\n--- Bike petrol estimate ---"
            );

            await selectOption(VEHICLE, "Bike");

            await waitForEstimateIdle();

            await selectOption(FUEL_TYPE, "Petrol");

            await waitForEstimateIdle();

            const bikeMileage =
                await waitForDefaultMileage(
                    "Two-wheeler"
                );

            await estimateFuel(
                "Two-wheeler",
                "Petrol",
                bikeMileage
            );

            // Exit without publishing.

            await click(buttonLocator("Cancel"));

            await verifyPath("/student-dashboard");

            console.log(
                "PASS: Cancel returned to dashboard"
            );

            console.log(
                "No ride was published or modified"
            );

            console.log(
                "TC-27 completed successfully"
            );
        }
    );

    // ======================================
    // TC-28 — FUEL COST DISTRIBUTION
    // AND RECALCULATION
    // ======================================

    it(
        "TC-28: Should distribute fuel cost equally and recalculate after passenger cancellation",
        async function () {

            // ==================================
            // PHASE 1: INITIAL HOST VERIFICATION
            // ==================================

            console.log(
                "\n--- Phase 1: Initial host verification ---"
            );

            await login(HOST, "Host");

            await openRide();

            const ownRideButton = await visible(
                buttonLocator("Your Published Ride")
            );

            assert.strictEqual(
                await ownRideButton.isEnabled(),
                false
            );

            assert.ok(
                await isVisible(
                    textLocator("Available Ride")
                ),
                "Controlled ride is not active"
            );

            const ride = await getRideIdentity();

            verifyFutureDeparture(ride);

            const hostCosts = await readRideCosts();

            console.log(
                `Controlled route: ${ride.source} → ${ride.destination}`
            );

            console.log(
                `Departure: ${ride.date}, ${ride.time}`
            );

            assert.strictEqual(
                hostCosts.totalSeats,
                4,
                "Expected four total passenger seats"
            );

            assert.strictEqual(
                hostCosts.availableSeats,
                3,
                "Expected one accepted passenger before cancellation"
            );

            console.log(
                "PASS: Controlled ride seats 3/4"
            );

            verifyFuelFormula(hostCosts);

            const initialRequests =
                await verifyHostRequestCounts(
                    ride,
                    1
                );

            verifyDistribution(
                hostCosts,
                initialRequests.accepted
            );

            assert.strictEqual(
                hostCosts.totalSeats -
                hostCosts.availableSeats,
                initialRequests.accepted
            );

            console.log(
                "PASS: Seat count matches accepted passenger count"
            );

            await verifyPublishedCosts(
                ride,
                hostCosts
            );

            // Verify refresh persistence before cancellation.

            await driver.navigate().refresh();

            await verifyText("Ride Details");

            const refreshed = await readRideCosts();

            await compareCosts(
                refreshed,
                hostCosts,
                "Refreshed Ride Details"
            );

            compareSeats(
                refreshed,
                hostCosts,
                "Refreshed Ride Details"
            );

            // ==================================
            // PHASE 2: PASSENGER VERIFICATION
            // ==================================

            console.log(
                "\n--- Phase 2: Initial passenger verification ---"
            );

            await login(
                PASSENGER,
                "Passenger A"
            );

            await openRide();

            const passengerCosts =
                await readRideCosts();

            await compareCosts(
                passengerCosts,
                hostCosts,
                "Passenger Ride Details"
            );

            compareSeats(
                passengerCosts,
                hostCosts,
                "Passenger Ride Details"
            );

            verifyDistribution(
                passengerCosts,
                initialRequests.accepted
            );

            await verifyPassengerCosts(
                ride,
                hostCosts
            );

            console.log(
                "PASS: Host and passenger fuel costs are consistent"
            );

            console.log(
                "PASS: Rejected passenger excluded from cost sharing"
            );

            // Record baseline in terminal before changing data.

            console.log(
                "\n--- PRE-CANCELLATION BASELINE ---"
            );

            console.log(
                JSON.stringify({
                    rideId: RIDE_ID,
                    ride,
                    costs: hostCosts,
                    requests: initialRequests
                }, null, 2)
            );

            // ==================================
            // PHASE 3: ACTUAL CANCELLATION
            // ==================================

            console.log(
                "\n--- Phase 3: Cancel Passenger A ---"
            );

            await cancelAcceptedRequest(ride);

            // Verify passenger-side recalculated costs.

            const passengerAfterCancellation =
                await readRideCosts();

            verifyRecalculatedCosts(
                hostCosts,
                passengerAfterCancellation
            );

            // ==================================
            // PHASE 4: HOST RECALCULATION
            // ==================================

            console.log(
                "\n--- Phase 4: Host verification after cancellation ---"
            );

            await login(HOST, "Host");

            await openRide();

            const hostAfterCancellation =
                await readRideCosts();

            verifyRecalculatedCosts(
                hostCosts,
                hostAfterCancellation
            );

            await compareCosts(
                hostAfterCancellation,
                passengerAfterCancellation,
                "Host and cancelled passenger Ride Details"
            );

            compareSeats(
                hostAfterCancellation,
                passengerAfterCancellation,
                "Host and cancelled passenger Ride Details"
            );

            // Verify updated host request counts and statuses.

            const finalRequests =
                await verifyHostRequestCounts(
                    ride,
                    0,
                    initialRequests.requests
                );

            assert.strictEqual(
                finalRequests.accepted,
                0
            );

            assert.strictEqual(
                hostAfterCancellation.totalSeats -
                hostAfterCancellation.availableSeats,
                finalRequests.accepted
            );

            console.log(
                "PASS: Accepted passenger count reduced to zero"
            );

            console.log(
                "PASS: Rejected request remains unchanged"
            );

            console.log(
                "PASS: Updated seat count matches accepted passenger count"
            );

            await verifyPublishedCosts(
                ride,
                hostAfterCancellation
            );

            // ==================================
            // PHASE 5: REFRESH PERSISTENCE
            // ==================================

            console.log(
                "\n--- Phase 5: Refresh persistence ---"
            );

            await driver.navigate().refresh();

            await verifyText("Ride Details");

            const finalCosts =
                await readRideCosts();

            await compareCosts(
                finalCosts,
                hostAfterCancellation,
                "Refreshed recalculated Ride Details"
            );

            compareSeats(
                finalCosts,
                hostAfterCancellation,
                "Refreshed recalculated Ride Details"
            );

            verifyRecalculatedCosts(
                hostCosts,
                finalCosts
            );

            console.log(
                "PASS: Recalculated costs persist after refresh"
            );

            // ==================================
            // PHASE 6: PASSENGER RE-LOGIN
            // ==================================

            console.log(
                "\n--- Phase 6: Passenger re-login verification ---"
            );

            await login(
                PASSENGER,
                "Passenger A"
            );

            await verifyCancelledRequest(ride);

            const finalPassengerCosts =
                await readRideCosts();

            await compareCosts(
                finalPassengerCosts,
                finalCosts,
                "Passenger Ride Details after re-login"
            );

            compareSeats(
                finalPassengerCosts,
                finalCosts,
                "Passenger Ride Details after re-login"
            );

            console.log(
                "PASS: Cancellation persists after re-login"
            );

            // ==================================
            // FINAL SUMMARY
            // ==================================

            console.log(
                "\n--- TC-28 Final Summary ---"
            );

            console.log(
                `Initial accepted passengers: ${initialRequests.accepted}`
            );

            console.log(
                `Final accepted passengers: ${finalRequests.accepted}`
            );

            console.log(
                `Rejected passengers: ${finalRequests.rejected}`
            );

            const cancelledCount =
                finalRequests.requests.filter(
                    item => item.status === "CANCELLED"
                ).length;

            assert.strictEqual(
                cancelledCount,
                1
            );

            console.log(
                `Cancelled passengers: ${cancelledCount}`
            );

            console.log(
                `Initial available seats: ${hostCosts.availableSeats}/${hostCosts.totalSeats}`
            );

            console.log(
                `Final available seats: ${finalCosts.availableSeats}/${finalCosts.totalSeats}`
            );

            console.log(
                `Initial total fuel cost: ₹${hostCosts.total.toFixed(2)}`
            );

            console.log(
                `Final total fuel cost: ₹${finalCosts.total.toFixed(2)}`
            );

            console.log(
                `Initial individual contribution: ₹${hostCosts.perPerson.toFixed(2)}`
            );

            console.log(
                `Final individual contribution: ₹${finalCosts.perPerson.toFixed(2)}`
            );

            console.log(
                "PASS: Fuel cost redistribution after cancellation"
            );

            console.log(
                "No additional rides created"
            );

            console.log(
                "Only the controlled Passenger A request was cancelled"
            );

            console.log(
                "TC-28 completed successfully"
            );
        }
    );
});