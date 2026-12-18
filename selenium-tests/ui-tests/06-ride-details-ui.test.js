require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until, Key, error } = require("selenium-webdriver");const assert = require("assert");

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

const RIDE_HEADING = By.xpath(
    "//h1[normalize-space()='Ride Details']"
);

const RIDE_ERROR = By.xpath(
    "//h2[normalize-space()='Ride Not Found']"
);

const AVAILABLE_RIDES = By.xpath(
    "//main//section[.//h2[normalize-space()='Available Rides']]"
);

const HOST_SECTION = By.xpath(
    "//section[.//h2[normalize-space()='Ride Host Information']]"
);

const VEHICLE_SECTION = By.xpath(
    "//section[.//h2[normalize-space()='Vehicle Information']]"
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

    const element = await visible(
        textLocator(text)
    );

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

async function isVisible(locator) {

    const elements = await driver.findElements(
        locator
    );

    for (const element of elements) {

        if (await element.isDisplayed()) {

            return true;
        }
    }

    return false;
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
// WAIT FOR RIDE DETAILS PAGE
// ==========================================

async function waitForRideDetails() {

    await driver.wait(
        async () => {

            return (
                await isVisible(RIDE_HEADING) ||
                await isVisible(RIDE_ERROR)
            );
        },
        WAIT,
        "Ride details page did not finish loading"
    );

    return await isVisible(RIDE_HEADING);
}

// ==========================================
// FIND AN AVAILABLE RIDE
// ==========================================

async function findAvailableRide() {

    await driver.get(
        `${BASE_URL}/student-dashboard`
    );

    await verifyPath("/student-dashboard");

    await visible(
        By.xpath(
            "//main//p[normalize-space()='STUDENT DASHBOARD']"
        )
    );

    console.log("Student dashboard opened");

    const loadingLocator = By.xpath(
        "//p[normalize-space()='Loading your dashboard...']"
    );

    let emptySince = null;

    const result = await driver.wait(async () => {

        try {

            // Wait while dashboard data is loading.

            if (await isVisible(loadingLocator)) {

                emptySince = null;

                return false;
            }

            // Check for dashboard errors.

            const errors = await driver.findElements(
                By.css("main .bg-red-50, main .bg-red-100")
            );

            for (const dashboardError of errors) {

                if (await dashboardError.isDisplayed()) {

                    assert.fail(
                        `Dashboard error: ${await dashboardError.getText()}`
                    );
                }
            }

            // Locate a fresh section during every attempt.

            const sections = await driver.findElements(
                AVAILABLE_RIDES
            );

            if (sections.length === 0) {

                emptySince = null;

                return false;
            }

            const section = sections[0];

            const links = await section.findElements(
                By.css('a[href^="/ride/"]')
            );

            const ridePaths = [];

            for (const link of links) {

                if (await link.isDisplayed()) {

                    const href = await link.getAttribute("href");

                    ridePaths.push(
                        new URL(href).pathname
                    );
                }
            }

            if (ridePaths.length > 0) {

                return { ridePaths };
            }

            const sectionText = await section.getText();

            if (
                sectionText.includes(
                    "No available rides at the moment."
                )
            ) {

                if (emptySince === null) {

                    emptySince = Date.now();

                    console.log(
                        "Empty ride listing detected. Waiting for dashboard data..."
                    );
                }

                // Allow additional time for asynchronous loading.

                if (Date.now() - emptySince >= 15000) {

                    return { ridePaths: [] };
                }

            } else {

                emptySince = null;
            }

            return false;

        } catch (err) {

            if (err instanceof error.StaleElementReferenceError) {

                emptySince = null;

                return false;
            }

            throw err;
        }

    }, 60000, "Available rides section did not finish loading");

    console.log(
        `Available ride cards found: ${result.ridePaths.length}`
    );

    if (result.ridePaths.length === 0) {

        return null;
    }

    const ridePath = result.ridePaths[0];

    assert.ok(
        ridePath.startsWith("/ride/"),
        "Invalid ride details link"
    );

    console.log(`Selected ride: ${ridePath}`);

    await click(
        By.css(`main a[href="${ridePath}"]`)
    );

    await verifyPath(ridePath);

    const loaded = await waitForRideDetails();

    assert.ok(
        loaded,
        "An available ride link opened the Ride Not Found page"
    );

    console.log(
        "PASS: Available ride details opened successfully"
    );

    return ridePath;
}

// ==========================================
// READ A DISPLAYED RIDE FIELD
// ==========================================

async function getFieldValue(label) {

    const locator = By.xpath(
        `//main//p[normalize-space(.)='${label}']/following-sibling::*[1]`
    );

    const element = await visible(locator);

    const value = (await element.getText()).trim();

    assert.ok(
        value.length > 0,
        `${label} value is empty`
    );

    console.log(`${label}: ${value}`);

    return value;
}

// ==========================================
// VERIFY INVALID RIDE HANDLING
// ==========================================

async function verifyInvalidRide() {

    // Generate a syntactically valid but unassigned
    // test ObjectId with a negligible collision chance.

    const invalidId = require("crypto")
        .randomBytes(12)
        .toString("hex");

    await driver.get(
        `${BASE_URL}/ride/${invalidId}`
    );

    const loaded = await waitForRideDetails();

    assert.strictEqual(
        loaded,
        false,
        "An unknown ride unexpectedly displayed ride details"
    );

    await verifyText("Ride Not Found");

    console.log(
        "PASS: Unknown ride handled correctly"
    );

    // Verify Retry button

    await click(
        By.xpath(
            "//button[normalize-space()='Try Again']"
        )
    );

    const retryLoaded =
        await waitForRideDetails();

    assert.strictEqual(
        retryLoaded,
        false
    );

    await verifyText("Ride Not Found");

    console.log(
        "PASS: Retry preserves appropriate error state"
    );

    // Verify back navigation

    await click(
        By.linkText("Back to Find Rides")
    );

    await verifyPath("/find-rides");

    await verifyText("Find Your Ride");

    console.log(
        "PASS: Invalid ride recovery navigation"
    );
}

// ==========================================
// VERIFY JOURNEY INFORMATION
// ==========================================

async function verifyJourneyDetails() {

    await verifyText("Ride Details");

    await verifyText("RIDE INFORMATION");

    const source = await getFieldValue(
        "Starting Point"
    );

    const destination = await getFieldValue(
        "Destination"
    );

    assert.notStrictEqual(
        source.trim().toLowerCase(),
        destination.trim().toLowerCase(),
        "Starting point and destination are identical"
    );

    const date = await getFieldValue(
        "Travel Date"
    );

    assert.notStrictEqual(
        date,
        "Not available"
    );

    assert.ok(
        /\d{1,2}\s+[A-Za-z]+\s+\d{4}/.test(date),
        "Unexpected travel date format"
    );

    const time = await getFieldValue(
        "Departure Time"
    );

    assert.ok(
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
        "Invalid departure time format"
    );

    const seats = await getFieldValue(
        "Available Seats"
    );

    const seatMatch = seats.match(
        /^(\d+)\s*\/\s*(\d+)$/
    );

    assert.ok(
        seatMatch,
        "Invalid passenger seat information"
    );

    const available = Number(seatMatch[1]);

    const total = Number(seatMatch[2]);

    assert.ok(
        total >= 1 && total <= 7,
        "Total seats outside supported range"
    );

    assert.ok(
        available >= 0 && available <= total,
        "Available seats outside valid range"
    );

    await verifyText("Available Ride");

    console.log(
        "PASS: Journey and passenger seat information"
    );
}

// ==========================================
// VERIFY HOST INFORMATION
// ==========================================

async function verifyHostInformation() {

    await verifyText(
        "Ride Host Information"
    );

    const section = await visible(
        HOST_SECTION
    );

    const host = await section.findElement(
        By.tagName("h3")
    );

    const hostName = (await host.getText()).trim();

    assert.ok(
        hostName.length > 0,
        "Host name is missing"
    );

    assert.notStrictEqual(
        hostName,
        "EcoPool Member",
        "Actual host name is unavailable"
    );

    console.log(
        "PASS: Ride host name displayed"
    );

    await verifyText("Ride Host");

    const description = await section.findElement(
        By.css("p.leading-relaxed")
    );

    assert.ok(
        (await description.getText()).trim().length > 0,
        "Ride description or fallback message is missing"
    );

    console.log(
        "PASS: Ride description displayed"
    );

    const photos = await section.findElements(
        By.tagName("img")
    );

    let photoDisplayed = false;

    for (const photo of photos) {

        if (await photo.isDisplayed()) {

            photoDisplayed = true;

            break;
        }
    }

    console.log(
        `Host profile photograph displayed: ${photoDisplayed}`
    );

    // Profile photograph availability is recorded
    // separately because a photograph may be optional.
}

// ==========================================
// VERIFY VEHICLE INFORMATION
// ==========================================

async function verifyVehicleInformation() {

    await verifyText(
        "Vehicle Information"
    );

    await visible(VEHICLE_SECTION);

    const vehicle = await getFieldValue(
        "Vehicle"
    );

    assert.ok(
        /^(Car|Bike|Other)(\s|$)/.test(vehicle),
        "Unexpected vehicle category"
    );

    await getFieldValue(
        "Vehicle Number"
    );

    if (
        await isVisible(
            textLocator("Fuel Type")
        )
    ) {

        const fuel = await getFieldValue(
            "Fuel Type"
        );

        assert.ok(
            ["Petrol", "Diesel"].includes(fuel),
            "Unexpected fuel type"
        );

    } else {

        console.log(
            "NOTE: Fuel type not displayed for this ride"
        );
    }

    if (
        await isVisible(
            textLocator("Vehicle Mileage")
        )
    ) {

        const mileage = await getFieldValue(
            "Vehicle Mileage"
        );

        const match = mileage.match(
            /^(\d+(?:\.\d+)?)\s*km\/litre$/i
        );

        assert.ok(
            match,
            "Invalid mileage display"
        );

        assert.ok(
            Number(match[1]) > 0,
            "Mileage must be positive"
        );

    } else {

        console.log(
            "NOTE: Mileage not displayed for this ride"
        );
    }

    console.log(
        "PASS: Vehicle information verified"
    );
}

// ==========================================
// VERIFY HOST DRIVING LICENSE INFORMATION
// ==========================================

async function verifyLicenseInformation() {

    const section = await visible(
        HOST_SECTION
    );

    const hostText = await section.getText();

    const licenseElements =
        await driver.findElements(
            By.css(
                'main img[alt*="license" i], ' +
                'main img[alt*="licence" i], ' +
                'main a[aria-label*="license" i], ' +
                'main a[aria-label*="licence" i], ' +
                'main button[aria-label*="license" i], ' +
                'main button[aria-label*="licence" i]'
            )
        );

    let visibleLicenseElement = false;

    for (const element of licenseElements) {

        if (await element.isDisplayed()) {

            visibleLicenseElement = true;

            break;
        }
    }

    const licenseTextAvailable =
        /driving\s+licen[cs]e/i.test(hostText);

    const licenseInformationAvailable =
        visibleLicenseElement ||
        licenseTextAvailable;

    console.log(
        `Host driving license information displayed: ${licenseInformationAvailable}`
    );

    assert.ok(
        licenseInformationAvailable,
        "FR-12 violation: Host driving license information is missing from Ride Details."
    );

    console.log(
        "PASS: Host driving license information available"
    );
}

// ==========================================
// VERIFY ROUTE DISTANCE
// ==========================================

async function verifyRouteDistance() {

    const distance = await getFieldValue(
        "Route Distance"
    );

    const match = distance.match(
        /^(\d+(?:\.\d+)?)\s*km$/i
    );

    assert.ok(
        match,
        "Route distance is missing or has an invalid format"
    );

    assert.ok(
        Number(match[1]) > 0,
        "Route distance must be positive"
    );

    console.log(
        "PASS: Positive route distance displayed in kilometres"
    );
}

// ==========================================
// VERIFY ESTIMATED DURATION
// ==========================================

async function verifyEstimatedDuration() {

    if (
        !(await isVisible(
            textLocator("Estimated Duration")
        ))
    ) {

        console.log(
            "NOTE: Estimated duration is unavailable for this ride"
        );

        return;
    }

    const duration = await getFieldValue(
        "Estimated Duration"
    );

    const match = duration.match(
        /^(\d+(?:\.\d+)?)\s*mins$/i
    );

    assert.ok(
        match,
        "Invalid estimated duration format"
    );

    assert.ok(
        Number(match[1]) > 0,
        "Estimated duration must be positive"
    );

    console.log(
        "PASS: Estimated duration displayed"
    );
}

// ==========================================
// VERIFY GEOGRAPHICAL ROUTE MAP
// ==========================================

async function verifyRouteMap() {

    const mapLocator = By.css(

        "main .leaflet-container, " +

        "main .mapboxgl-map, " +

        "main .maplibregl-map, " +

        "main .gm-style, " +

        'main iframe[src*="google.com/maps"], ' +

        'main iframe[src*="maps.google.com"], ' +

        'main iframe[src*="openstreetmap.org"], ' +

        'main img[alt*="route map" i]'
    );

    const maps = await driver.findElements(
        mapLocator
    );

    let visibleMap = false;

    for (const map of maps) {

        if (!(await map.isDisplayed())) {

            continue;
        }

        const rect = await map.getRect();

        if (
            rect.width > 100 &&
            rect.height > 100
        ) {

            visibleMap = true;

            break;
        }
    }

    console.log(
        `Geographical route map displayed: ${visibleMap}`
    );

    assert.ok(
        visibleMap,
        "FR-13 violation: Geographical route map visualization is missing."
    );

    console.log(
        "PASS: Route map container displayed"
    );
}

// ==========================================
// TEST SUITE
// ==========================================

describe("EcoPool - Ride Details UI Testing", function () {

    this.timeout(180000);

    before(function () {

        assert.ok(
            BASE_URL,
            "BASE_URL missing from .env"
        );

        assert.ok(
            STUDENT_ID,
            "REG_STUDENT_ID missing from .env"
        );

        assert.ok(
            STUDENT_PASSWORD,
            "REG_STUDENT_PASSWORD missing from .env"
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
    // TC-22 — COMPLETE RIDE DETAILS
    // ======================================

    it(
        "TC-22: Should display complete ride details, host, license, vehicle and seat information",
        async function () {

            // Negative scenario

            await verifyInvalidRide();

            // Positive scenario

            const ridePath =
                await findAvailableRide();

            if (!ridePath) {

                console.log(
                    "BLOCKED: Complete ride details verification requires an available ride."
                );

                this.skip();
            }

            await verifyJourneyDetails();

            await verifyHostInformation();

            await verifyVehicleInformation();

            await verifyText(
                "Approximate Fuel Cost"
            );

            await verifyText(
                "Interested in this ride?"
            );

            const requestButton = await visible(
                By.xpath(
                    "//section[.//h2[normalize-space()='Interested in this ride?']]//button"
                )
            );

            assert.ok(
                await requestButton.isDisplayed()
            );

            console.log(
                "PASS: Ride request control displayed"
            );

            // Verify navigation

            await click(
                By.linkText("← Back to Find Rides")
            );

            await verifyPath("/find-rides");

            await verifyText("Find Your Ride");

            console.log(
                "PASS: Back to Find Rides navigation"
            );

            // Reopen ride to verify license information

            await driver.get(
                `${BASE_URL}${ridePath}`
            );

            assert.ok(
                await waitForRideDetails()
            );

            // FR-12 assertion

            await verifyLicenseInformation();

            console.log(
                "TC-22 completed successfully"
            );
        }
    );

    // ======================================
    // TC-23 — ROUTE VISUALIZATION
    // ======================================

    it(
        "TC-23: Should display journey locations, route distance and geographical route map",
        async function () {

            const ridePath =
                await findAvailableRide();

            if (!ridePath) {

                console.log(
                    "BLOCKED: Route visualization requires an available ride."
                );

                this.skip();
            }

            await verifyText(
                "Ride Details"
            );

            const source = await getFieldValue(
                "Starting Point"
            );

            const destination = await getFieldValue(
                "Destination"
            );

            assert.notStrictEqual(
                source.trim().toLowerCase(),
                destination.trim().toLowerCase()
            );

            console.log(
                "PASS: Route endpoints displayed"
            );

            // Route distance

            const distanceAvailable =
                await isVisible(
                    textLocator("Route Distance")
                );

            if (distanceAvailable) {

                await verifyRouteDistance();

            } else {

                console.log(
                    "NOTE: Route distance is missing for this ride"
                );
            }

            // Estimated duration

            await verifyEstimatedDuration();

            // FR-13 map requirement

            await verifyRouteMap();

            assert.ok(
                distanceAvailable,
                "FR-13 violation: Route distance is missing."
            );

            console.log(
                "TC-23 completed successfully"
            );
        }
    );
});