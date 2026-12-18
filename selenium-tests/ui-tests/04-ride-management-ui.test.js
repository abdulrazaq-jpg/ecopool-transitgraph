require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const {
    Builder,
    By,
    until,
    Key
} = require("selenium-webdriver");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");


// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

const BASE_URL = (
    process.env.BASE_URL ||
    "https://ecopool-2026.vercel.app"
).replace(/\/+$/, "");

const STUDENT_ID = process.env.REG_STUDENT_ID;
const STUDENT_PASSWORD = process.env.REG_STUDENT_PASSWORD;

const FIXTURES = path.join(__dirname, "../fixtures");

const VALID_PNG = path.join(
    FIXTURES,
    "profile-photo-1.png"
);

const INVALID_FILE = path.join(
    FIXTURES,
    "invalid-file.txt"
);

const OVERSIZED_FILE = path.join(
    FIXTURES,
    "oversized-photo.png"
);

const WAIT = 30000;


// ==========================================
// TEST SUITE
// ==========================================

describe("EcoPool - Ride Management UI Testing", function () {

    this.timeout(180000);

    let driver;
    let temporaryDirectory;


    // ======================================
    // COMMON HELPER FUNCTIONS
    // ======================================

    function textLocator(text) {

        return By.xpath(
            `//*[normalize-space(.)='${text}']`
        );
    }

    function buttonLocator(text) {

        return By.xpath(
            `//button[normalize-space(.)='${text}']`
        );
    }

    function field(name) {

        return By.name(name);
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

        await visible(textLocator(text));

        console.log("Verified:", text);
    }

    async function scroll(element) {

        await driver.executeScript(
            `arguments[0].scrollIntoView({
                block: "center",
                inline: "nearest",
                behavior: "instant"
            });`,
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

        const element = await visible(locator);

        await clickElement(element);
    }

    async function fill(locator, value) {

        const element = await visible(locator);

        await driver.wait(
            until.elementIsEnabled(element),
            WAIT
        );

        await scroll(element);

        await element.sendKeys(
            Key.chord(Key.CONTROL, "a"),
            Key.BACK_SPACE
        );

        if (value !== "") {
            await element.sendKeys(value);
        }

        assert.equal(
            await element.getAttribute("value"),
            value
        );
    }

    async function verifyPath(expectedPath) {

        await driver.wait(async () => {

            const currentUrl = await driver.getCurrentUrl();

            return new URL(currentUrl).pathname === expectedPath;

        }, WAIT);
    }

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
            By.css("form button[type='submit']")
        );

        await verifyPath("/student-dashboard");

        console.log("Student login successful");
    }

    async function openCreateRide() {

        await driver.get(`${BASE_URL}/create-ride`);

        await verifyText("Create a Ride");

        await visible(field("source"));

        console.log("Create Ride page opened");
    }

    async function openProfile() {

        await driver.get(`${BASE_URL}/profile`);

        await verifyText("Driving License");

        await visible(
            By.css(
                "input[type='file'][accept*='.jpg']"
            )
        );
    }

    async function openPublishedRides() {

        await driver.get(
            `${BASE_URL}/my-published-rides`
        );

        await verifyText("My Published Rides");

        const errors = await driver.findElements(
By.css("main div.bg-red-100.text-red-700.rounded-lg")        );

        assert.equal(
            errors.length,
            0,
            "Published rides page displays a loading error"
        );
    }

    async function getValue(name) {

        const element = await visible(field(name));

        return element.getAttribute("value");
    }

    async function getOptions(name) {

        const element = await visible(field(name));

        const options = await element.findElements(
            By.tagName("option")
        );

        return Promise.all(
            options.map(option =>
                option.getAttribute("value")
            )
        );
    }

    async function selectOption(name, value) {

        const element = await visible(field(name));

        await scroll(element);

        const option = await element.findElement(
            By.css(`option[value="${value}"]`)
        );

        await option.click();

        assert.equal(
            await getValue(name),
            value
        );
    }

    async function validity(name) {

        const element = await visible(field(name));

        return driver.executeScript(
            `return {
                valid: arguments[0].validity.valid,
                valueMissing:
                    arguments[0].validity.valueMissing,
                rangeUnderflow:
                    arguments[0].validity.rangeUnderflow,
                stepMismatch:
                    arguments[0].validity.stepMismatch
            };`,
            element
        );
    }

    // Date/time inputs use native browser controls.
    // Set their values through the DOM and dispatch
    // input/change events for React.

    async function setNativeValue(name, value) {

        const element = await visible(field(name));

        await scroll(element);

        await driver.executeScript(
            `
            const input = arguments[0];
            const value = arguments[1];

            const setter =
                Object.getOwnPropertyDescriptor(
                    HTMLInputElement.prototype,
                    "value"
                ).set;

            setter.call(input, value);

            input.dispatchEvent(
                new Event("input", { bubbles: true })
            );

            input.dispatchEvent(
                new Event("change", { bubbles: true })
            );
            `,
            element,
            value
        );

        assert.equal(
            await getValue(name),
            value
        );
    }

    async function localDate(offset = 0) {

        return driver.executeScript(
            `
            const date = new Date();

            date.setDate(
                date.getDate() + arguments[0]
            );

            const year = date.getFullYear();

            const month = String(
                date.getMonth() + 1
            ).padStart(2, "0");

            const day = String(
                date.getDate()
            ).padStart(2, "0");

            return year + "-" + month + "-" + day;
            `,
            offset
        );
    }

    async function getLicenseButton() {

        return visible(
            By.xpath(
                "//button[" +
                "normalize-space(.)='Submit License' or " +
                "normalize-space(.)='Replace License']"
            )
        );
    }

    async function getLicenseStatus() {

        const status = await visible(
            By.xpath(
                "//span[" +
                "normalize-space(.)='SUBMITTED' or " +
                "normalize-space(.)='NOT SUBMITTED']"
            )
        );

        return status.getText();
    }

    async function selectLicense(filePath) {

        const input = await visible(
            By.css(
                "input[type='file'][accept*='.jpg']"
            )
        );

        await scroll(input);

        await input.sendKeys(filePath);
    }

    async function verifyLicensePreview() {

        const preview = await visible(
            By.css(
                "img[alt='Selected driving license']"
            )
        );

        assert.ok(
            (await preview.getAttribute("src"))
                .startsWith("blob:"),
            "Expected local image preview"
        );

        await driver.wait(async () => {

            return driver.executeScript(
                "return arguments[0].naturalWidth > 0;",
                preview
            );

        }, WAIT);

        assert.equal(
            await (await getLicenseButton()).isEnabled(),
            true
        );
    }

    async function verifyNoLicensePreview() {

        const previews = await driver.findElements(
            By.css(
                "img[alt='Selected driving license']"
            )
        );

        assert.equal(previews.length, 0);

        assert.equal(
            await (await getLicenseButton()).isEnabled(),
            false
        );
    }

    async function getRideCards() {

        return driver.findElements(
            By.xpath(
                "//button[normalize-space(.)='View Ride →']" +
                "/ancestor::div[" +
                ".//button[normalize-space(.)='Edit Ride']" +
                "][1]"
            )
        );
    }

    async function cardButton(card, text) {

        return card.findElement(
            By.xpath(
                `.//button[normalize-space(.)='${text}']`
            )
        );
    }

    async function cardStatus(card) {

        const status = await card.findElement(
            By.xpath(
                ".//span[" +
                "contains(@class,'rounded-full') and " +
                "contains(@class,'text-xs')]"
            )
        );

        return status.getText();
    }

    async function cardDetail(card, label) {

        const detail = await card.findElement(
            By.xpath(
                `.//p[normalize-space(.)='${label}']` +
                "/following-sibling::strong"
            )
        );

        return detail.getText();
    }

    async function summaryCount(label) {

        const count = await visible(
            By.xpath(
                `//p[normalize-space(.)='${label}']` +
                "/preceding-sibling::h2"
            )
        );

        const value = Number(await count.getText());

        assert.ok(
            Number.isInteger(value) && value >= 0
        );

        return value;
    }


    // ======================================
    // TEST SETUP
    // ======================================

    before(function () {

        assert.ok(
            STUDENT_ID,
            "REG_STUDENT_ID is missing"
        );

        assert.ok(
            STUDENT_PASSWORD,
            "REG_STUDENT_PASSWORD is missing"
        );

        for (const file of [
            VALID_PNG,
            INVALID_FILE,
            OVERSIZED_FILE
        ]) {

            assert.ok(
                fs.existsSync(file),
                `Missing fixture: ${file}`
            );
        }

        assert.ok(
            fs.statSync(VALID_PNG).size <=
            4 * 1024 * 1024
        );

        assert.ok(
            fs.statSync(OVERSIZED_FILE).size >
            4 * 1024 * 1024
        );

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "ecopool-ui-")
        );

        console.log(
            "Environment and file fixtures verified"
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

    after(function () {

        if (temporaryDirectory) {

            fs.rmSync(temporaryDirectory, {
                recursive: true,
                force: true
            });
        }
    });


    // ======================================
    // TC-12
    // DRIVING LICENSE FILE VALIDATION
    // ======================================

    it("TC-12: Should validate driving license file selection and preview", async function () {

        await openProfile();

        const originalStatus = await getLicenseStatus();

        console.log(
            "Original license status:",
            originalStatus
        );

        await verifyText(
            "Accepted formats: JPG, JPEG and PNG. Maximum size: 4 MB."
        );

        // Scenario 1: No file

        await verifyNoLicensePreview();

        console.log(
            "PASS: Submission disabled without file"
        );

        // Scenario 2: Invalid file format

        await selectLicense(INVALID_FILE);

        await verifyText(
            "Invalid file. Only JPG, JPEG and PNG images are allowed."
        );

        await verifyNoLicensePreview();

        console.log(
            "PASS: Invalid file rejected"
        );

        // Scenario 3: Oversized image

        await selectLicense(OVERSIZED_FILE);

        await verifyText(
            "File size must not exceed 4 MB."
        );

        await verifyNoLicensePreview();

        console.log(
            "PASS: Oversized image rejected"
        );

        // Scenario 4: Valid PNG

        await selectLicense(VALID_PNG);

        await verifyLicensePreview();

        console.log(
            "PASS: Valid PNG preview displayed"
        );

        // Generate genuine JPEG image fixtures
        // using the browser's canvas.

        const jpegData = await driver.executeScript(
            `
            const canvas =
                document.createElement("canvas");

            canvas.width = 300;
            canvas.height = 300;

            const context =
                canvas.getContext("2d");

            context.fillStyle = "#338855";

            context.fillRect(0, 0, 300, 300);

            return canvas.toDataURL("image/jpeg");
            `
        );

        const jpegBuffer = Buffer.from(
            jpegData.split(",")[1],
            "base64"
        );

        for (const extension of ["jpg", "jpeg"]) {

            const imagePath = path.join(
                temporaryDirectory,
                `license-test.${extension}`
            );

            fs.writeFileSync(
                imagePath,
                jpegBuffer
            );

            await openProfile();

            await selectLicense(imagePath);

            await verifyLicensePreview();

            console.log(
                `PASS: Valid ${extension.toUpperCase()} preview displayed`
            );
        }

        // Reload without submitting any image.

        await openProfile();

        await verifyNoLicensePreview();

        assert.equal(
            await getLicenseStatus(),
            originalStatus
        );

        console.log(
            "PASS: Original license status preserved"
        );

        console.log(
            "TC-12 completed without uploading a license"
        );
    });


    // ======================================
    // TC-13
    // CREATE RIDE INTERFACE
    // ======================================

        it("TC-13: Should display the Create Ride interface and enforce license eligibility", async function () {

        this.timeout(300000);

        const HOST_ID = process.env.HOST_STUDENT_ID;
        const HOST_PASSWORD = process.env.HOST_STUDENT_PASSWORD;

        assert.ok(HOST_ID, "HOST_STUDENT_ID is missing");
        assert.ok(HOST_PASSWORD, "HOST_STUDENT_PASSWORD is missing");

        const rideData = {
            source: "Hubli",
            destination: "KLE Technological University",
            date: await localDate(3),
            time: "10:00",
            vehicle: "Bike",
            vehicleType: "Two-wheeler",
            seats: "1",
            fuel: "Petrol",
            mileage: "45",
            description: `Selenium TC-13 Test Ride ${Date.now()}`
        };

        const licenseError =
            "Please submit your driving license before publishing a ride.";

        const cardLocator = By.css(
            "main div.bg-white.rounded-xl.p-6.shadow-sm.hover\\:shadow-md"
        );

        const shortDate = new Date(
            `${rideData.date}T00:00:00Z`
        ).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "UTC"
        });

        const longDate = new Date(
            `${rideData.date}T00:00:00Z`
        ).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC"
        });

        function normalize(value) {
            return value.replace(/\s+/g, " ").trim();
        }

        async function publishedCount() {

            const element = await visible(
                By.xpath(
                    "//p[normalize-space(.)='Total Published Rides']" +
                    "/preceding-sibling::h2[1]"
                )
            );

            const count = Number(await element.getText());

            assert.ok(
                Number.isInteger(count) && count >= 0,
                "Invalid published ride count"
            );

            return count;
        }

        async function cardField(card, label) {

            const element = await card.findElement(
                By.xpath(
                    `.//p[normalize-space(.)='${label}']` +
                    "/following-sibling::*[1]"
                )
            );

            return normalize(await element.getText());
        }

        async function matchingCards() {

            const cards = await driver.findElements(cardLocator);
            const matches = [];

            for (const card of cards) {

                const source = await cardField(card, "FROM");
                const destination = await cardField(card, "TO");
                const date = await cardField(card, "Travel Date");
                const time = await cardField(card, "Departure");

                if (
                    source === rideData.source &&
                    destination === rideData.destination &&
                    date === shortDate &&
                    time === rideData.time
                ) {
                    matches.push(card);
                }
            }

            return matches;
        }

        async function detailValue(label) {

            const element = await visible(
                By.xpath(
                    `//main//p[normalize-space(.)='${label}']` +
                    "/following-sibling::*[1]"
                )
            );

            return normalize(await element.getText());
        }

        async function completeRideForm() {

            await openCreateRide();

            await driver.wait(async () => {

                const mileageInput = await visible(
                    field("vehicleMileage")
                );

                return (
                    await mileageInput.getAttribute("placeholder")
                ) !== "Loading default...";

            }, WAIT);

            await driver.sleep(1500);

            await selectOption("vehicle", rideData.vehicle);

            assert.equal(
                await getValue("vehicleType"),
                rideData.vehicleType
            );

            assert.equal(
                await getValue("totalSeats"),
                rideData.seats
            );

            assert.deepEqual(
                await getOptions("totalSeats"),
                ["1"]
            );

            await selectOption("fuelType", rideData.fuel);

            await fill(
                field("vehicleMileage"),
                rideData.mileage
            );

            await setNativeValue("date", rideData.date);
            await setNativeValue("time", rideData.time);

            await fill(
                field("description"),
                rideData.description
            );

            await fill(
                field("source"),
                rideData.source
            );

            await fill(
                field("destination"),
                rideData.destination
            );

            await fill(field("vehicleNumber"), "");

            await driver.wait(async () => {

                const buttons = await driver.findElements(
                    buttonLocator("Calculate Route")
                );

                return (
                    buttons.length === 1 &&
                    await buttons[0].isEnabled()
                );

            }, 60000);

            await click(
                buttonLocator("Calculate Route")
            );

            const distance = await driver.wait(async () => {

                const elements = await driver.findElements(
                    By.xpath(
                        "//p[starts-with(normalize-space(.),'Distance:')]/strong"
                    )
                );

                if (elements.length !== 1) {
                    return false;
                }

                const value = parseFloat(
                    await elements[0].getText()
                );

                return value > 0 ? value : false;

            }, 60000, "Route calculation did not complete");

            await click(
                buttonLocator("Estimate Fuel Cost")
            );

            const estimatedCost = await driver.wait(async () => {

                const elements = await driver.findElements(
                    By.xpath(
                        "//p[starts-with(normalize-space(.)," +
                        "'Approx. Total Fuel Cost:')]/strong"
                    )
                );

                if (elements.length !== 1) {
                    return false;
                }

                const value = Number(
                    (await elements[0].getText())
                        .replace(/[^\d.]/g, "")
                );

                return value > 0 ? value : false;

            }, 60000, "Fuel estimation did not complete");

            for (const name of [
                "source",
                "destination",
                "date",
                "time",
                "totalSeats",
                "vehicle",
                "vehicleType",
                "fuelType",
                "vehicleMileage"
            ]) {

                assert.equal(
                    (await validity(name)).valid,
                    true,
                    `${name} is invalid`
                );
            }

            assert.equal(
                await getValue("source"),
                rideData.source
            );

            assert.equal(
                await getValue("destination"),
                rideData.destination
            );

            assert.equal(
                await getValue("date"),
                rideData.date
            );

            assert.equal(
                await getValue("time"),
                rideData.time
            );

            assert.equal(
                await getValue("vehicleMileage"),
                rideData.mileage
            );

            assert.equal(
                await getValue("vehicleNumber"),
                ""
            );

            assert.equal(
                await getValue("description"),
                rideData.description
            );

            console.log("PASS: Valid ride form completed");
            console.log("Route distance:", distance, "km");
            console.log("Estimated fuel cost:", estimatedCost);

            return {
                distance,
                estimatedCost
            };
        }


        // ======================================
        // PHASE 1: CREATE RIDE INTERFACE
        // ======================================

        console.log(
            "\n--- Phase 1: Create Ride interface ---"
        );

        await openProfile();

        assert.equal(
            await getLicenseStatus(),
            "NOT SUBMITTED",
            "Passenger must not have a submitted license"
        );

        console.log(
            "PASS: Passenger license NOT SUBMITTED"
        );

        await openCreateRide();

        for (const heading of [
            "Journey Details",
            "Vehicle Details",
            "Cost Details"
        ]) {
            await verifyText(heading);
        }

        for (const name of [
            "source",
            "destination",
            "date",
            "time",
            "totalSeats",
            "vehicle",
            "vehicleType",
            "fuelType"
        ]) {

            const element = await visible(field(name));

            assert.equal(
                await element.isEnabled(),
                true
            );

            assert.equal(
                await element.getAttribute("required"),
                "true",
                `${name} should be required`
            );

            console.log(
                "PASS: Required control:",
                name
            );
        }

        for (const name of [
            "vehicleMileage",
            "vehicleNumber",
            "fuelCostEstimate",
            "description"
        ]) {

            const element = await visible(field(name));

            assert.equal(
                await element.getAttribute("required"),
                null,
                `${name} should be optional`
            );
        }

        await visible(buttonLocator("Publish Ride"));
        await visible(buttonLocator("Calculate Route"));
        await visible(buttonLocator("Estimate Fuel Cost"));

        await click(buttonLocator("Cancel"));

        await verifyPath("/student-dashboard");

        console.log(
            "PASS: Cancel returns to dashboard"
        );


        // ======================================
        // PHASE 2: PUBLICATION WITHOUT LICENSE
        // ======================================

        console.log(
            "\n--- Phase 2: Publication without license ---"
        );

        await openPublishedRides();

        const passengerCountBefore = await publishedCount();

        await completeRideForm();

        await click(buttonLocator("Publish Ride"));

        await driver.wait(async () => {

            const currentPath = new URL(
                await driver.getCurrentUrl()
            ).pathname;

            assert.notEqual(
                currentPath,
                "/my-published-rides",
                "Ride was published without a submitted license"
            );

            const messages = await driver.findElements(
                By.xpath(
                    `//main//form//p[normalize-space(.)='${licenseError}']`
                )
            );

            return (
                messages.length === 1 &&
                await messages[0].isDisplayed()
            );

        }, 60000, "Expected license rejection was not displayed");

        await verifyPath("/create-ride");

        console.log(
            "PASS: Exact license rejection displayed"
        );

        console.log(licenseError);

        await openPublishedRides();

        assert.equal(
            await publishedCount(),
            passengerCountBefore,
            "Published ride count changed after rejection"
        );

        console.log(
            "PASS: Rejected publication created no ride"
        );


        // ======================================
        // PHASE 3: HOST LOGIN
        // ======================================

        console.log(
            "\n--- Phase 3: Host license eligibility ---"
        );

        await driver.quit();
        driver = null;

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/login`);

        await fill(
            By.id("institutionalId"),
            HOST_ID
        );

        await fill(
            By.id("password"),
            HOST_PASSWORD
        );

        await click(
            By.css("form button[type='submit']")
        );

        await verifyPath("/student-dashboard");

        console.log("Host login successful");

        await openProfile();

        assert.equal(
            await getLicenseStatus(),
            "SUBMITTED",
            "Host must have a submitted driving license"
        );

        console.log(
            "PASS: Host license SUBMITTED"
        );

        const hostName = await getValue("fullName");

        assert.ok(
            hostName.trim().length > 0,
            "Host name is missing"
        );

        await openPublishedRides();

        const hostCountBefore = await publishedCount();

        assert.equal(
            (await matchingCards()).length,
            0,
            "A matching test ride already exists. Stop to prevent duplicate publication."
        );

        console.log(
            "Host published rides before:",
            hostCountBefore
        );


        // ======================================
        // PHASE 4: SUCCESSFUL PUBLICATION
        // ======================================

        console.log(
            "\n--- Phase 4: Successful ride publication ---"
        );

        await completeRideForm();

        console.log("Publishing controlled ride:", rideData);

        await click(buttonLocator("Publish Ride"));

        await driver.wait(async () => {

            const currentPath = new URL(
                await driver.getCurrentUrl()
            ).pathname;

            if (currentPath === "/my-published-rides") {
                return true;
            }

            const errors = await driver.findElements(
                By.css(
                    "main form > p.text-red-600"
                )
            );

            for (const element of errors) {

                if (await element.isDisplayed()) {

                    throw new Error(
                        "Publication rejected: " +
                        await element.getText()
                    );
                }
            }

            return false;

        }, 90000, "Successful publication navigation not detected");

        await verifyText("My Published Rides");

        console.log(
            "PASS: Publication redirected to My Published Rides"
        );

        assert.equal(
            await publishedCount(),
            hostCountBefore + 1,
            "Exactly one new ride should be published"
        );

        const matches = await matchingCards();

        assert.equal(
            matches.length,
            1,
            "New published ride missing or ambiguous"
        );

        const card = matches[0];

        const cardText = await card.getText();

        assert.ok(
            cardText.includes("ACTIVE"),
            "New ride must be ACTIVE"
        );

        assert.ok(
            cardText.includes("Bike · Two-wheeler · Petrol"),
            "Incorrect vehicle information"
        );

        assert.equal(
            await cardField(card, "Available Seats"),
            "1/1"
        );

        assert.equal(
            await cardField(card, "Total Requests"),
            "0"
        );

        assert.equal(
            await cardField(card, "Pending Requests"),
            "0"
        );

        assert.equal(
            await cardField(card, "Mileage Used"),
            "45 km/L"
        );

        for (const label of [
            "Edit Ride",
            "Cancel Ride",
            "Manage Requests"
        ]) {

            const button = await card.findElement(
                By.xpath(
                    `.//button[normalize-space(.)='${label}']`
                )
            );

            assert.equal(
                await button.isDisplayed(),
                true
            );

            assert.equal(
                await button.isEnabled(),
                true
            );
        }

        console.log(
            "PASS: New ride card and initial state verified"
        );


        // ======================================
        // PHASE 5: EXACT RIDE DETAILS
        // ======================================

        console.log(
            "\n--- Phase 5: Published ride details ---"
        );

        await clickElement(
            await card.findElement(
                By.xpath(
                    ".//button[normalize-space(.)='View Ride →']"
                )
            )
        );

        await verifyText("Ride Details");

        const ridePath = new URL(
            await driver.getCurrentUrl()
        ).pathname;

        assert.match(
            ridePath,
            /^\/ride\/[a-f0-9]{24}$/i,
            "Invalid published ride URL"
        );

        const newRideId = ridePath.split("/").pop();

        console.log(
            "NEW CONTROLLED RIDE ID:",
            newRideId
        );

        assert.notEqual(
            newRideId,
            process.env.TEST_RIDE_ID,
            "Existing controlled ride must remain unchanged"
        );

        assert.equal(
            await detailValue("Starting Point"),
            rideData.source
        );

        assert.equal(
            await detailValue("Destination"),
            rideData.destination
        );

        assert.equal(
            await detailValue("Travel Date"),
            longDate
        );

        assert.equal(
            await detailValue("Departure Time"),
            rideData.time
        );

        assert.equal(
            (await detailValue("Available Seats"))
                .replace(/\s/g, ""),
            "1/1"
        );

        assert.equal(
            await detailValue("Vehicle"),
            "Bike (Two-wheeler)"
        );

        assert.equal(
            await detailValue("Fuel Type"),
            "Petrol"
        );

        assert.equal(
            await detailValue("Vehicle Mileage"),
            "45 km/litre"
        );

        assert.equal(
            await detailValue("Vehicle Number"),
            "Not provided"
        );

        assert.ok(
            parseFloat(
                await detailValue("Route Distance")
            ) > 0
        );

        const hostSection = await visible(
            By.xpath(
                "//section[.//h2[normalize-space(.)='Ride Host Information']]"
            )
        );

        const displayedHost = await hostSection.findElement(
            By.tagName("h3")
        );

        assert.equal(
            normalize(await displayedHost.getText()),
            normalize(hostName)
        );

        assert.ok(
            (await hostSection.getText()).includes(
                rideData.description
            ),
            "Published description does not match"
        );

        const ownRideButton = await visible(
            buttonLocator("Your Published Ride")
        );

        assert.equal(
            await ownRideButton.isEnabled(),
            false
        );

        console.log(
            "PASS: Published details and ownership verified"
        );


        // ======================================
        // PHASE 6: REFRESH PERSISTENCE
        // ======================================

        console.log(
            "\n--- Phase 6: Publication persistence ---"
        );

        await driver.navigate().refresh();

        await verifyText("Ride Details");

        await verifyPath(ridePath);

        assert.equal(
            await detailValue("Starting Point"),
            rideData.source
        );

        assert.equal(
            await detailValue("Destination"),
            rideData.destination
        );

        assert.equal(
            (await detailValue("Available Seats"))
                .replace(/\s/g, ""),
            "1/1"
        );

        await openPublishedRides();

        assert.equal(
            await publishedCount(),
            hostCountBefore + 1
        );

        assert.equal(
            (await matchingCards()).length,
            1
        );

        console.log(
            "PASS: Published ride persisted after refresh"
        );


        // ======================================
        // PHASE 7: PASSENGER VISIBILITY
        // ======================================

        console.log(
            "\n--- Phase 7: Passenger visibility ---"
        );

        await driver.quit();
        driver = null;

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await login();

        await openPublishedRides();

        assert.equal(
            await publishedCount(),
            passengerCountBefore
        );

        assert.equal(
            (await matchingCards()).length,
            0,
            "Host ride appeared in passenger published rides"
        );

        await driver.get(`${BASE_URL}${ridePath}`);

        await verifyText("Ride Details");

        await verifyPath(ridePath);

        const requestButton = await visible(
            buttonLocator("Request to Join")
        );

        assert.equal(
            await requestButton.isEnabled(),
            true
        );

        console.log(
            "PASS: New ride accessible to eligible passenger"
        );

        console.log(
            "PASS: Host ride excluded from passenger published rides"
        );


        // ======================================
        // FINAL SUMMARY
        // ======================================

        console.log("\n--- TC-13 Final Summary ---");

        console.log("PASS: Create Ride interface");
        console.log("PASS: Required and optional controls");
        console.log("PASS: Cancel navigation");
        console.log("PASS: Publication without license rejected");
        console.log("PASS: Rejected submission created no ride");
        console.log("PASS: Host license eligibility");
        console.log("PASS: Successful ride publication");
        console.log("PASS: Initial ride status and capacity");
        console.log("PASS: Published journey and vehicle details");
        console.log("PASS: Host ownership");
        console.log("PASS: Refresh persistence");
        console.log("PASS: Passenger visibility");

        console.log("\nNew controlled ride:");

        console.log(JSON.stringify({
            rideId: newRideId,
            source: rideData.source,
            destination: rideData.destination,
            date: rideData.date,
            time: rideData.time,
            vehicle: rideData.vehicle,
            vehicleType: rideData.vehicleType,
            seats: 1,
            status: "ACTIVE"
        }, null, 2));

        console.log(
            "Exactly one new test ride published"
        );

        console.log(
            "No existing rides or requests intentionally modified"
        );

        console.log("TC-13 completed successfully");
    });


    // ======================================
    // TC-14
    // SOURCE AND DESTINATION VALIDATION
    // ======================================

    it("TC-14: Should validate starting point and destination inputs", async function () {

        await openCreateRide();

        // Scenario 1: Empty source and destination

        assert.equal(
            (await validity("source")).valueMissing,
            true
        );

        assert.equal(
            (await validity("destination")).valueMissing,
            true
        );

        await click(
            buttonLocator("Calculate Route")
        );

        await verifyText(
            "Please enter both starting point and destination."
        );

        console.log(
            "PASS: Empty locations rejected"
        );

        // Scenario 2: Only source entered

        await fill(
            field("source"),
            "Hubballi"
        );

        assert.equal(
            (await validity("source")).valid,
            true
        );

        assert.equal(
            (await validity("destination")).valueMissing,
            true
        );

        console.log(
            "PASS: Destination remains mandatory"
        );

        // Scenario 3: Identical locations

        await fill(
            field("destination"),
            "Hubballi"
        );

        await click(
            buttonLocator("Calculate Route")
        );

        await verifyText(
            "Starting point and destination cannot be the same."
        );

        console.log(
            "PASS: Identical locations rejected"
        );

        // Scenario 4: Case-insensitive comparison

        await fill(
            field("destination"),
            "HUBBALLI"
        );

        await click(
            buttonLocator("Calculate Route")
        );

        await verifyText(
            "Starting point and destination cannot be the same."
        );

        console.log(
            "PASS: Case-insensitive duplicate rejected"
        );

        // Scenario 5: Different locations

        await fill(
            field("destination"),
            "Dharwad"
        );

        assert.equal(
            await getValue("source"),
            "Hubballi"
        );

        assert.equal(
            await getValue("destination"),
            "Dharwad"
        );

        assert.equal(
            (await validity("source")).valid,
            true
        );

        assert.equal(
            (await validity("destination")).valid,
            true
        );

        console.log(
            "PASS: Different location text accepted"
        );

        console.log(
            "NOTE: Route calculation and geographical accuracy are tested separately."
        );

        console.log(
            "NOTE: Location autocomplete is not implemented in the current UI."
        );
    });


    // ======================================
    // TC-15
    // DATE AND TIME VALIDATION
    // ======================================

    it("TC-15: Should validate travel date and departure time controls", async function () {

        await openCreateRide();

        const dateInput = await visible(
            field("date")
        );

        const timeInput = await visible(
            field("time")
        );

        assert.equal(
            await dateInput.getAttribute("type"),
            "date"
        );

        assert.equal(
            await timeInput.getAttribute("type"),
            "time"
        );

        // Scenario 1: Empty date and time

        assert.equal(
            (await validity("date")).valueMissing,
            true
        );

        assert.equal(
            (await validity("time")).valueMissing,
            true
        );

        console.log(
            "PASS: Empty date and time are invalid"
        );

        const yesterday = await localDate(-1);
        const today = await localDate(0);
        const tomorrow = await localDate(1);
        const futureDate = await localDate(7);

        assert.equal(
            await dateInput.getAttribute("min"),
            today,
            "Minimum travel date must be today"
        );

        // Scenario 2: Past date

        await setNativeValue(
            "date",
            yesterday
        );

        assert.equal(
            (await validity("date")).rangeUnderflow,
            true
        );

        console.log(
            "PASS: Yesterday is invalid"
        );

        // Scenario 3: Current date

        await setNativeValue(
            "date",
            today
        );

        assert.equal(
            (await validity("date")).valid,
            true
        );

        console.log(
            "PASS: Today's date accepted"
        );

        // Scenario 4: Tomorrow

        await setNativeValue(
            "date",
            tomorrow
        );

        assert.equal(
            (await validity("date")).valid,
            true
        );

        console.log(
            "PASS: Tomorrow accepted"
        );

        // Scenario 5: Future date

        await setNativeValue(
            "date",
            futureDate
        );

        assert.equal(
            (await validity("date")).valid,
            true
        );

        console.log(
            "PASS: Future date accepted"
        );

        // Scenario 6: Valid time boundaries

        for (const time of [
            "00:00",
            "09:30",
            "12:00",
            "23:59"
        ]) {

            await setNativeValue(
                "time",
                time
            );

            assert.equal(
                (await validity("time")).valid,
                true
            );

            console.log(
                "PASS: Valid time accepted:",
                time
            );
        }

        console.log(
            "NOTE: Same-day past-time rejection requires publication validation and is not verified here."
        );
    });


    // ======================================
    // TC-16
    // VEHICLE AND PASSENGER SEATS
    // ======================================

    it("TC-16: Should validate vehicle, fuel, mileage and passenger seat controls", async function () {

        await openCreateRide();

        // Vehicle options

        assert.deepEqual(
            await getOptions("vehicle"),
            ["", "Car", "Bike", "Other"]
        );

        // Vehicle type options

        assert.deepEqual(
            await getOptions("vehicleType"),
            ["", "Two-wheeler", "Four-wheeler"]
        );

        // Fuel options

        assert.deepEqual(
            await getOptions("fuelType"),
            ["Petrol", "Diesel"]
        );

        console.log(
            "PASS: Vehicle and fuel options verified"
        );

        // Scenario 1: Car

        await selectOption(
            "vehicle",
            "Car"
        );

        assert.equal(
            await getValue("vehicleType"),
            "Four-wheeler"
        );

        assert.deepEqual(
            await getOptions("totalSeats"),
            ["1", "2", "3", "4", "5", "6", "7"]
        );

        for (let seats = 1; seats <= 7; seats++) {

            await selectOption(
                "totalSeats",
                String(seats)
            );

            console.log(
                "PASS: Car seats accepted:",
                seats
            );
        }

        // Scenario 2: Bike

        await selectOption(
            "vehicle",
            "Bike"
        );

        assert.equal(
            await getValue("vehicleType"),
            "Two-wheeler"
        );

        assert.deepEqual(
            await getOptions("totalSeats"),
            ["1"]
        );

        assert.equal(
            await getValue("totalSeats"),
            "1"
        );

        console.log(
            "PASS: Bike restricted to one passenger"
        );

        // Scenario 3: Other vehicle

        await selectOption(
            "vehicle",
            "Other"
        );

        await selectOption(
            "vehicleType",
            "Four-wheeler"
        );

        assert.deepEqual(
            await getOptions("totalSeats"),
            ["1", "2", "3", "4", "5", "6", "7"]
        );

        console.log(
            "PASS: Other vehicle accepted"
        );

        // Scenario 4: Fuel types

        for (const fuel of [
            "Petrol",
            "Diesel"
        ]) {

            await selectOption(
                "fuelType",
                fuel
            );

            console.log(
                "PASS: Fuel selected:",
                fuel
            );
        }

        // Scenario 5: Mileage boundaries

        await setNativeValue(
            "vehicleMileage",
            "-1"
        );

        assert.equal(
            (await validity("vehicleMileage"))
                .rangeUnderflow,
            true
        );

        await setNativeValue(
            "vehicleMileage",
            "0"
        );

        assert.equal(
            (await validity("vehicleMileage"))
                .rangeUnderflow,
            true
        );

        for (const mileage of [
            "0.1",
            "15.5",
            "45"
        ]) {

            await setNativeValue(
                "vehicleMileage",
                mileage
            );

            assert.equal(
                (await validity("vehicleMileage")).valid,
                true
            );
        }

        await setNativeValue(
            "vehicleMileage",
            ""
        );

        assert.equal(
            (await validity("vehicleMileage")).valid,
            true
        );

        console.log(
            "PASS: Mileage input boundaries verified"
        );

        // Scenario 6: Optional vehicle number

        await fill(
            field("vehicleNumber"),
            ""
        );

        assert.equal(
            (await validity("vehicleNumber")).valid,
            true
        );

        await fill(
            field("vehicleNumber"),
            "KA01AB1234"
        );

        console.log(
            "PASS: Optional registration number verified"
        );

        // Scenario 7: Optional description

        const description = await visible(
            field("description")
        );

        assert.equal(
            await description.getAttribute("maxlength"),
            "500"
        );

        await fill(
            field("description"),
            "Selenium UI test journey"
        );

        await verifyText(
            "24/500 characters"
        );

        await fill(
            field("description"),
            ""
        );

        await verifyText(
            "0/500 characters"
        );

        console.log(
            "PASS: Description and character counter verified"
        );

        // Cancel without publishing.

        await click(
            buttonLocator("Cancel")
        );

        await verifyPath("/student-dashboard");

        console.log(
            "TC-16 completed without publishing a ride"
        );
    });


    // ======================================
    // TC-17
    // MY PUBLISHED RIDES INTERFACE
    // ======================================

        it("TC-17: Should display published ride summaries, details and action controls", async function () {
        this.timeout(300000);

        const rideId = process.env.TEST_RIDE_ID;
        const hostId = process.env.HOST_STUDENT_ID;
        const hostPassword = process.env.HOST_STUDENT_PASSWORD;

        assert.match(rideId || "", /^[a-f0-9]{24}$/i);
        assert.ok(hostId && hostPassword, "Host credentials missing");
        assert.notEqual(hostId, STUDENT_ID);

        const ridePath = `/ride/${rideId}`;

        const cardLocator = By.css(
            "main div.bg-white.rounded-xl.p-6.shadow-sm.hover\\:shadow-md"
        );

        // ======================================
        // LOCAL HELPER FUNCTIONS
        // ======================================

        function dateKey(text) {
            const match = text.trim().match(
                /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/
            );

            assert.ok(match, `Invalid date: ${text}`);

            const months = [
                "jan", "feb", "mar", "apr",
                "may", "jun", "jul", "aug",
                "sep", "oct", "nov", "dec"
            ];

            const month = months.indexOf(
                match[2].slice(0, 3).toLowerCase()
            ) + 1;

            assert.ok(month > 0);

            return `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
        }

        async function detail(label) {
            const element = await visible(
                By.xpath(
                    `//main//p[normalize-space(.)='${label}']/following-sibling::*[1]`
                )
            );

            return (await element.getText()).trim();
        }

        async function cardValue(card, label) {
            const element = await card.findElement(
                By.xpath(
                    `.//p[normalize-space(.)='${label}']/following-sibling::*[1]`
                )
            );

            return (await element.getText()).trim();
        }

        function count(text) {
            assert.match(text, /^\d+$/);

            return Number(text);
        }

        function amount(text) {
            const match = text.match(
                /₹\s*([\d,]+\.\d{2})/
            );

            assert.ok(
                match,
                `Missing currency amount: ${text}`
            );

            return Number(
                match[1].replace(/,/g, "")
            );
        }

        // ======================================
        // READ AND VALIDATE PUBLISHED RIDE CARD
        // ======================================

        async function readCard(card) {
            const text = await card.getText();

            const seats = await cardValue(
                card,
                "Available Seats"
            );

            assert.match(seats, /^\d+\/\d+$/);

            const [available, capacity] =
                seats.split("/").map(Number);

            assert.ok(
                capacity > 0 &&
                available <= capacity
            );

            const result = {
                source: await cardValue(card, "FROM"),

                destination: await cardValue(card, "TO"),

                date: dateKey(
                    await cardValue(card, "Travel Date")
                ),

                time: await cardValue(card, "Departure"),

                status: await cardStatus(card),

                seats,

                total: count(
                    await cardValue(card, "Total Requests")
                ),

                pending: count(
                    await cardValue(card, "Pending Requests")
                ),

                cost: amount(
                    await cardValue(card, "Approx. Fuel Cost")
                ),

                text
            };

            assert.ok(
                result.source &&
                result.destination &&
                result.status
            );

            assert.match(
                result.time,
                /^([01]\d|2[0-3]):[0-5]\d$/
            );

            assert.ok(
                result.pending <= result.total
            );

            for (const action of [
                "View Ride →",
                "Edit Ride",
                "Cancel Ride",
                "Manage Requests"
            ]) {
                assert.ok(
                    await (
                        await cardButton(card, action)
                    ).isDisplayed()
                );
            }

            for (const action of [
                "View Ride →",
                "Manage Requests"
            ]) {
                assert.ok(
                    await (
                        await cardButton(card, action)
                    ).isEnabled()
                );
            }

            if (result.status !== "ACTIVE") {
                assert.equal(
                    await (
                        await cardButton(card, "Edit Ride")
                    ).isEnabled(),
                    false
                );

                assert.equal(
                    await (
                        await cardButton(card, "Cancel Ride")
                    ).isEnabled(),
                    false
                );
            }

            return result;
        }

        // ======================================
        // VERIFY SUMMARY AGAINST DISPLAYED CARDS
        // ======================================

        async function snapshot() {
            const cards = await driver.findElements(
                cardLocator
            );

            const rows = [];

            for (const card of cards) {
                rows.push(await readCard(card));
            }

            const total = await summaryCount(
                "Total Published Rides"
            );

            const active = await summaryCount(
                "Active Rides"
            );

            const requests = await summaryCount(
                "Total Received Requests"
            );

            const pendingElement = await visible(
                By.xpath(
                    "//main//p[normalize-space(.)='Total Received Requests']/following-sibling::p[1]"
                )
            );

            const pendingText =
                await pendingElement.getText();

            const pendingMatch =
                pendingText.match(/^(\d+) Pending$/);

            assert.ok(pendingMatch);

            const pending = Number(pendingMatch[1]);

            assert.equal(
                rows.length,
                total
            );

            assert.equal(
                rows.filter(
                    row => row.status === "ACTIVE"
                ).length,
                active
            );

            assert.equal(
                rows.reduce(
                    (sum, row) => sum + row.total,
                    0
                ),
                requests
            );

            assert.equal(
                rows.reduce(
                    (sum, row) => sum + row.pending,
                    0
                ),
                pending
            );

            console.log(
                `PASS: Summary counts: total=${total}, active=${active}, requests=${requests}, pending=${pending}`
            );

            return {
                total,
                active,
                requests,
                pending,

                rows: rows.map(
                    row => JSON.stringify(row)
                ).sort()
            };
        }

        // ======================================
        // PHASE 1: PASSENGER PUBLISHED RIDES
        // ======================================

        console.log(
            "\n--- Phase 1: Passenger published rides ---"
        );

        await openPublishedRides();

        const passenger = await snapshot();

        if (passenger.total === 0) {
            await verifyText(
                "No rides published yet"
            );

            await click(
                By.linkText("Create Your First Ride")
            );

            await verifyPath("/create-ride");

            await verifyText("Create a Ride");

            console.log(
                "PASS: Passenger empty state and navigation"
            );
        }

        // ======================================
        // PHASE 2: HOST LOGIN
        // ======================================

        console.log(
            "\n--- Phase 2: Host login and controlled ride ---"
        );

        await driver.quit();

        driver = null;

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/login`);

        await fill(
            By.id("institutionalId"),
            hostId
        );

        await fill(
            By.id("password"),
            hostPassword
        );

        await click(
            By.css("form button[type='submit']")
        );

        await verifyPath("/student-dashboard");

        // Retrieve host name through the profile UI.

        await driver.get(`${BASE_URL}/profile`);

        const hostName = await getValue("fullName");

        assert.ok(hostName.trim());

        // Open the exact controlled ride.

        await driver.get(`${BASE_URL}${ridePath}`);

        await verifyPath(ridePath);

        await verifyText("Ride Details");

        const ownButton = await visible(
            buttonLocator("Your Published Ride")
        );

        assert.equal(
            await ownButton.isEnabled(),
            false
        );

        const actualHost = await (
            await visible(
                By.xpath(
                    "//section[.//h2[normalize-space(.)='Ride Host Information']]//h3"
                )
            )
        ).getText();

        assert.equal(actualHost, hostName);

        // Capture current ride details from the UI.

        const fixture = {
            source: await detail("Starting Point"),

            destination: await detail("Destination"),

            date: dateKey(
                await detail("Travel Date")
            ),

            time: await detail("Departure Time"),

            seats: (
                await detail("Available Seats")
            ).replace(/\s/g, ""),

            vehicle: await detail("Vehicle"),

            fuel: await detail("Fuel Type"),

            mileage: parseFloat(
                await detail("Vehicle Mileage")
            ),

            distance: parseFloat(
                await detail("Route Distance")
            ),

            cost: amount(
                await detail("Approximate Total Fuel Cost")
            ),

            perPerson: amount(
                await detail("Approximate Cost Per Person")
            )
        };

        const departure = Date.parse(
            `${fixture.date}T${fixture.time}:00+05:30`
        );

        const active = (
            await driver.findElements(
                textLocator("Available Ride")
            )
        ).length > 0;

        if (
            !active ||
            departure - Date.now() <= 3600000 ||
            fixture.seats !== "4/4"
        ) {
            console.log(
                "BLOCKED: Controlled active ride must have 4/4 seats and depart more than one hour from now"
            );

            this.skip();
        }

        assert.ok(
            fixture.mileage > 0 &&
            fixture.distance > 0 &&
            fixture.cost > 0
        );

        console.log(
            "PASS: Controlled ride ownership verified",
            fixture
        );

        // ======================================
        // LOCATE THE CONTROLLED PUBLISHED CARD
        // ======================================

        async function controlledCard() {
            const matches = [];

            const cards = await driver.findElements(
                cardLocator
            );

            for (const card of cards) {
                const row = await readCard(card);

                if (
                    row.source === fixture.source &&
                    row.destination === fixture.destination &&
                    row.date === fixture.date &&
                    row.time === fixture.time
                ) {
                    matches.push({
                        card,
                        row
                    });
                }
            }

            assert.equal(
                matches.length,
                1,
                "Controlled ride missing or ambiguous"
            );

            return matches[0];
        }

        // ======================================
        // PHASE 3: PUBLISHED RIDE CARDS
        // ======================================

        console.log(
            "\n--- Phase 3: Published ride cards and summary ---"
        );

        await openPublishedRides();

        await verifyText("Your Rides");

        const baseline = await snapshot();

        let selected = await controlledCard();

        assert.equal(
            selected.row.status,
            "ACTIVE"
        );

        assert.equal(
            selected.row.seats,
            fixture.seats
        );

        assert.equal(
            selected.row.cost,
            fixture.cost
        );

        assert.equal(
            selected.row.total,
            2
        );

        assert.equal(
            selected.row.pending,
            0
        );

        // Vehicle and fuel details.

        assert.ok(
            selected.row.text.includes(
                fixture.vehicle
                    .replace(" (", " · ")
                    .replace(/\)$/, "")
            )
        );

        assert.ok(
            selected.row.text.includes(
                fixture.fuel
            )
        );

        // Mileage and distance consistency.

        assert.equal(
            parseFloat(
                await cardValue(
                    selected.card,
                    "Mileage Used"
                )
            ),
            fixture.mileage
        );

        assert.equal(
            parseFloat(
                await cardValue(
                    selected.card,
                    "Route Distance"
                )
            ),
            fixture.distance
        );

        // Per-person cost consistency.

        const perPerson = selected.row.text.match(
            /~₹\s*([\d,]+\.\d{2})\s*\/ person/
        );

        assert.ok(
            perPerson,
            "Per-person cost missing"
        );

        assert.equal(
            Number(
                perPerson[1].replace(/,/g, "")
            ),
            fixture.perPerson
        );

        // Eligible ride actions must be enabled.

        assert.ok(
            await (
                await cardButton(
                    selected.card,
                    "Edit Ride"
                )
            ).isEnabled()
        );

        assert.ok(
            await (
                await cardButton(
                    selected.card,
                    "Cancel Ride"
                )
            ).isEnabled()
        );

        console.log(
            "PASS: Controlled card details, cost and eligible actions"
        );

        // ======================================
        // PHASE 4: VIEW RIDE NAVIGATION
        // ======================================

        console.log(
            "\n--- Phase 4: Exact View Ride navigation ---"
        );

        await clickElement(
            await cardButton(
                selected.card,
                "View Ride →"
            )
        );

        await verifyPath(ridePath);

        await verifyText("Ride Details");

        assert.equal(
            await detail("Starting Point"),
            fixture.source
        );

        assert.equal(
            await detail("Destination"),
            fixture.destination
        );

        assert.equal(
            dateKey(
                await detail("Travel Date")
            ),
            fixture.date
        );

        assert.equal(
            await detail("Departure Time"),
            fixture.time
        );

        assert.equal(
            (
                await detail("Available Seats")
            ).replace(/\s/g, ""),
            fixture.seats
        );

        console.log(
            "PASS: Exact controlled ride opened"
        );

        // ======================================
        // PHASE 5: MANAGE REQUESTS NAVIGATION
        // ======================================

        console.log(
            "\n--- Phase 5: Manage Requests navigation ---"
        );

        await openPublishedRides();

        selected = await controlledCard();

        await clickElement(
            await cardButton(
                selected.card,
                "Manage Requests"
            )
        );

        await verifyPath("/ride-requests");

        await verifyText("Manage Ride Requests");

        assert.equal(
            (
                await driver.findElements(
                    By.css(
                        "main div.bg-red-50.border-red-200.text-red-700"
                    )
                )
            ).length,
            0
        );

        async function requestCount(label) {
            const element = await visible(
                By.xpath(
                    `//main//p[normalize-space(.)='${label}']/following-sibling::h2`
                )
            );

            return count(
                await element.getText()
            );
        }

        assert.equal(
            await requestCount("Total Requests"),
            selected.row.total
        );

        assert.equal(
            await requestCount("Pending Requests"),
            selected.row.pending
        );

        assert.equal(
            await requestCount("Accepted Requests"),
            0
        );

        await verifyText("1 rejected");

        const requestCards = await driver.findElements(
            By.xpath(
                "//main//div[contains(@class,'rounded-xl') and contains(@class,'p-6')][.//p[normalize-space(.)='REQUESTED RIDE']]"
            )
        );

        assert.equal(
            requestCards.length,
            2
        );

        const statuses = [];

        for (const card of requestCards) {
            assert.equal(
                await cardValue(card, "FROM"),
                fixture.source
            );

            assert.equal(
                await cardValue(card, "TO"),
                fixture.destination
            );

            assert.equal(
                dateKey(
                    await cardValue(card, "Travel Date")
                ),
                fixture.date
            );

            assert.equal(
                await cardValue(card, "Departure"),
                fixture.time
            );

            const status = await card.findElement(
                By.xpath(
                    ".//span[normalize-space(.)='CANCELLED' or normalize-space(.)='REJECTED']"
                )
            );

            statuses.push(
                await status.getText()
            );
        }

        assert.deepEqual(
            statuses.sort(),
            ["CANCELLED", "REJECTED"]
        );

        console.log(
            "PASS: Controlled ride request counts and statuses verified"
        );

        // ======================================
        // PHASE 6: REFRESH PERSISTENCE
        // ======================================

        console.log(
            "\n--- Phase 6: Refresh persistence and create navigation ---"
        );

        await click(
            By.linkText("← Back to My Published Rides")
        );

        await verifyPath("/my-published-rides");

        await openPublishedRides();

        await driver.navigate().refresh();

        await verifyText("My Published Rides");

        assert.equal(
            (
                await driver.findElements(
                    By.css(
                "main div.bg-red-100.text-red-700.rounded-lg"                    )
                )
            ).length,
            0
        );

        assert.deepEqual(
            await snapshot(),
            baseline,
            "Published ride data changed after refresh"
        );

        console.log(
            "PASS: Published ride data persisted after refresh"
        );

        // ======================================
        // CREATE NEW RIDE NAVIGATION
        // ======================================

        await click(
            By.linkText("+ Create New Ride")
        );

        await verifyPath("/create-ride");

        await verifyText("Create a Ride");

        console.log(
            "PASS: Create New Ride navigation"
        );

        console.log(
            "TC-17 completed successfully; no rides or requests modified"
        );
    });


    // ======================================
    // TC-18
    // EDIT AND CANCELLATION RESTRICTIONS
    // ======================================

       it("TC-18: Should enforce ride editing, ownership and cancellation departure restrictions", async function () {

        this.timeout(360000);

        const HOST_ID = process.env.HOST_STUDENT_ID;
        const HOST_PASSWORD = process.env.HOST_STUDENT_PASSWORD;

        assert.ok(HOST_ID, "HOST_STUDENT_ID missing");
        assert.ok(HOST_PASSWORD, "HOST_STUDENT_PASSWORD missing");

        const protectedRideIds = [
            process.env.TEST_RIDE_ID,
            process.env.TEST_BIKE_RIDE_ID
        ];

        const cardLocator = By.css(
            "main div.bg-white.rounded-xl.p-6.shadow-sm.hover\\:shadow-md"
        );

        const source = "Hubli";
        const destination = "KLE Technological University";

        function normalize(value) {
            return value.replace(/\s+/g, " ").trim();
        }

        function shortDate(date) {

            return new Date(
                `${date}T00:00:00Z`
            ).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                timeZone: "UTC"
            });
        }

        async function publishedPage() {

            await driver.get(
                `${BASE_URL}/my-published-rides`
            );

            await verifyText("My Published Rides");

            const errors = await driver.findElements(
                By.css(
                    "main div.bg-red-100.text-red-700.rounded-lg"
                )
            );

            assert.equal(
                errors.length,
                0,
                "Published rides page failed to load"
            );
        }

        async function cardValue(card, label) {

            const element = await card.findElement(
                By.xpath(
                    `.//p[normalize-space(.)='${label}']` +
                    "/following-sibling::*[1]"
                )
            );

            return normalize(await element.getText());
        }

        async function findCards(fixture) {

            const cards = await driver.findElements(
                cardLocator
            );

            const matches = [];

            for (const card of cards) {

                const from = await cardValue(card, "FROM");
                const to = await cardValue(card, "TO");

                const date = await cardValue(
                    card,
                    "Travel Date"
                );

                const time = await cardValue(
                    card,
                    "Departure"
                );

                if (
                    from === fixture.source &&
                    to === fixture.destination &&
                    date === shortDate(fixture.date) &&
                    time === fixture.time
                ) {
                    matches.push(card);
                }
            }

            return matches;
        }

        async function findCard(fixture) {

            const matches = await findCards(fixture);

            assert.equal(
                matches.length,
                1,
                "Controlled ride missing or ambiguous"
            );

            return matches[0];
        }

        async function detailValue(label) {

            const element = await visible(
                By.xpath(
                    `//main//p[normalize-space(.)='${label}']` +
                    "/following-sibling::*[1]"
                )
            );

            return normalize(await element.getText());
        }

        async function remainingMinutes(fixture) {

            return driver.executeScript(
                `
                const [year, month, day] =
                    arguments[0].split("-").map(Number);

                const [hours, minutes] =
                    arguments[1].split(":").map(Number);

                const departure = new Date(
                    year,
                    month - 1,
                    day,
                    hours,
                    minutes,
                    0,
                    0
                );

                return (
                    departure.getTime() - Date.now()
                ) / 60000;
                `,
                fixture.date,
                fixture.time
            );
        }

        async function verifyDescription(description) {

            const section = await visible(
                By.xpath(
                    "//section[.//h2[normalize-space(.)='Ride Host Information']]"
                )
            );

            assert.ok(
                (await section.getText()).includes(
                    description
                ),
                "Ride description does not match"
            );
        }

        async function openFixtureDetails(fixture) {

            const card = await findCard(fixture);

            await clickElement(
                await cardButton(card, "View Ride →")
            );

            await verifyText("Ride Details");

            const currentPath = new URL(
                await driver.getCurrentUrl()
            ).pathname;

            assert.match(
                currentPath,
                /^\/ride\/[a-f0-9]{24}$/i
            );

            const id = currentPath.split("/").pop();

            assert.ok(
                !protectedRideIds.includes(id),
                "Attempted to modify a protected test ride"
            );

            if (fixture.id) {

                assert.equal(
                    id,
                    fixture.id,
                    "Unexpected controlled ride ID"
                );
            }

            fixture.id = id;

            await verifyDescription(
                fixture.description
            );

            return id;
        }

        async function verifyFixtureIdentity(fixture) {

            await publishedPage();

            await openFixtureDetails(fixture);

            await publishedPage();

            return findCard(fixture);
        }

        async function waitForPublishedPage() {

            await driver.wait(async () => {

                const currentPath = new URL(
                    await driver.getCurrentUrl()
                ).pathname;

                if (
                    currentPath === "/my-published-rides"
                ) {
                    return true;
                }

                const errors = await driver.findElements(
                    By.css("main form > p.text-red-600")
                );

                for (const element of errors) {

                    if (await element.isDisplayed()) {

                        throw new Error(
                            "Ride operation failed: " +
                            await element.getText()
                        );
                    }
                }

                return false;

            }, 90000, "Published rides navigation failed");

            await verifyText("My Published Rides");
        }

        async function createFixture(fixture) {

            await publishedPage();

            const countBefore = await summaryCount(
                "Total Published Rides"
            );

            assert.equal(
                (await findCards(fixture)).length,
                0,
                "Matching ride already exists. Do not publish again."
            );

            await openCreateRide();

            await driver.wait(async () => {

                const element = await visible(
                    field("vehicleMileage")
                );

                return (
                    await element.getAttribute("placeholder")
                ) !== "Loading default...";

            }, WAIT);

            await driver.sleep(1500);

            await selectOption("vehicle", "Car");
            await selectOption("vehicleType", "Four-wheeler");
            await selectOption("totalSeats", "2");
            await selectOption("fuelType", "Petrol");

            await fill(
                field("vehicleMileage"),
                "18"
            );

            await setNativeValue(
                "date",
                fixture.date
            );

            await setNativeValue(
                "time",
                fixture.time
            );

            await fill(
                field("description"),
                fixture.description
            );

            await fill(
                field("source"),
                fixture.source
            );

            await fill(
                field("destination"),
                fixture.destination
            );

            await fill(
                field("vehicleNumber"),
                ""
            );

            for (const name of [
                "source",
                "destination",
                "date",
                "time",
                "totalSeats",
                "vehicle",
                "vehicleType",
                "fuelType",
                "vehicleMileage"
            ]) {

                assert.equal(
                    (await validity(name)).valid,
                    true,
                    `Invalid fixture field: ${name}`
                );
            }

            console.log(
                "Publishing fixture:",
                fixture
            );

            await click(
                buttonLocator("Publish Ride")
            );

            await waitForPublishedPage();

            assert.equal(
                await summaryCount("Total Published Rides"),
                countBefore + 1
            );

            const card = await findCard(fixture);

            assert.equal(
                await cardStatus(card),
                "ACTIVE"
            );

            assert.equal(
                await cardValue(card, "Available Seats"),
                "2/2"
            );

            assert.equal(
                await cardValue(card, "Total Requests"),
                "0"
            );

            const id = await openFixtureDetails(
                fixture
            );

            console.log(
                "CONTROLLED FIXTURE ID:",
                id
            );

            await publishedPage();

            return fixture;
        }

        async function switchToHost() {

            await driver.quit();
            driver = null;

            driver = await new Builder()
                .forBrowser("chrome")
                .build();

            await driver.manage().window().maximize();

            await driver.get(`${BASE_URL}/login`);

            await fill(
                By.id("institutionalId"),
                HOST_ID
            );

            await fill(
                By.id("password"),
                HOST_PASSWORD
            );

            await click(
                By.css("form button[type='submit']")
            );

            await verifyPath("/student-dashboard");

            await openProfile();

            assert.equal(
                await getLicenseStatus(),
                "SUBMITTED"
            );

            console.log(
                "PASS: Host login and license eligibility"
            );
        }

        async function switchToPassenger() {

            await driver.quit();
            driver = null;

            driver = await new Builder()
                .forBrowser("chrome")
                .build();

            await driver.manage().window().maximize();

            await login();
        }


        // ======================================
        // PHASE 1: HOST LOGIN AND FIXTURE CREATION
        // ======================================

        console.log(
            "\n--- Phase 1: Controlled fixture creation ---"
        );

        await switchToHost();

        const farRide = {
            source,
            destination,
            date: await localDate(4),
            time: "11:15",
            description: "Selenium TC-18 Edit and Cancel Fixture"
        };

        await createFixture(farRide);

        console.log(
            "EDIT AND CANCEL FIXTURE ID:",
            farRide.id
        );

        assert.ok(
            await remainingMinutes(farRide) > 60
        );


        // ======================================
        // PHASE 2: ELIGIBLE ACTION CONTROLS
        // ======================================

        console.log(
            "\n--- Phase 2: Eligible action controls ---"
        );

        let card = await verifyFixtureIdentity(
            farRide
        );

        assert.equal(
            await cardStatus(card),
            "ACTIVE"
        );

        assert.equal(
            await (
                await cardButton(card, "Edit Ride")
            ).isEnabled(),
            true
        );

        assert.equal(
            await (
                await cardButton(card, "Cancel Ride")
            ).isEnabled(),
            true
        );

        console.log(
            "PASS: Edit and Cancel enabled above one hour"
        );


        // ======================================
        // PHASE 3: EDIT FORM PREFILL
        // ======================================

        console.log(
            "\n--- Phase 3: Edit form prefill ---"
        );

        await clickElement(
            await cardButton(card, "Edit Ride")
        );

        await verifyPath("/create-ride");

        await verifyText("Edit Ride");

        const expectedFields = {
            source: farRide.source,
            destination: farRide.destination,
            date: farRide.date,
            time: farRide.time,
            vehicle: "Car",
            vehicleType: "Four-wheeler",
            totalSeats: "2",
            fuelType: "Petrol",
            vehicleMileage: "18",
            vehicleNumber: "",
            description: farRide.description
        };

        for (const [name, expected] of Object.entries(
            expectedFields
        )) {

            assert.equal(
                await getValue(name),
                expected,
                `Incorrect prefilled field: ${name}`
            );

            console.log(
                "PASS: Prefilled field:",
                name
            );
        }

        await visible(
            buttonLocator("Update Ride")
        );


        // ======================================
        // PHASE 4: DISCARD UNSAVED CHANGES
        // ======================================

        console.log(
            "\n--- Phase 4: Discard unsaved changes ---"
        );

        await fill(
            field("description"),
            "Unsaved Selenium change"
        );

        await click(
            buttonLocator("Cancel")
        );

        await verifyPath(
            "/my-published-rides"
        );

        await verifyText(
            "My Published Rides"
        );

        await openFixtureDetails(farRide);

        console.log(
            "PASS: Cancel discarded unsaved changes"
        );


        // ======================================
        // PHASE 5: ACTUAL RIDE UPDATE
        // ======================================

        console.log(
            "\n--- Phase 5: Actual ride update ---"
        );

        card = await verifyFixtureIdentity(
            farRide
        );

        const publishedBefore = await summaryCount(
            "Total Published Rides"
        );

        await clickElement(
            await cardButton(card, "Edit Ride")
        );

        await verifyText("Edit Ride");

        const updatedDescription =
            "Selenium TC-18 Updated Ride";

        await selectOption(
            "totalSeats",
            "3"
        );

        await fill(
            field("description"),
            updatedDescription
        );

        assert.equal(
            await getValue("totalSeats"),
            "3"
        );

        assert.equal(
            await getValue("description"),
            updatedDescription
        );

        await click(
            buttonLocator("Update Ride")
        );

        await waitForPublishedPage();

        assert.equal(
            await summaryCount("Total Published Rides"),
            publishedBefore,
            "Editing must not create a new ride"
        );

        farRide.description = updatedDescription;

        card = await findCard(farRide);

        assert.equal(
            await cardValue(card, "Available Seats"),
            "3/3"
        );

        assert.equal(
            await cardStatus(card),
            "ACTIVE"
        );

        await openFixtureDetails(farRide);

        assert.equal(
            (await detailValue("Available Seats"))
                .replace(/\s/g, ""),
            "3/3"
        );

        console.log(
            "PASS: Ride updated successfully"
        );

        console.log(
            "PASS: Original ride ID preserved"
        );

        console.log(
            "PASS: Seat capacity changed from 2/2 to 3/3"
        );

        console.log(
            "PASS: Updated description displayed"
        );


        // ======================================
        // PHASE 6: UPDATE PERSISTENCE
        // ======================================

        console.log(
            "\n--- Phase 6: Update persistence ---"
        );

        await driver.navigate().refresh();

        await verifyText("Ride Details");

        await verifyPath(
            `/ride/${farRide.id}`
        );

        await verifyDescription(
            updatedDescription
        );

        assert.equal(
            (await detailValue("Available Seats"))
                .replace(/\s/g, ""),
            "3/3"
        );

        console.log(
            "PASS: Updated ride persisted after refresh"
        );


        // ======================================
        // PHASE 7: PASSENGER OWNERSHIP RESTRICTIONS
        // ======================================

        console.log(
            "\n--- Phase 7: Ownership restrictions ---"
        );

        await switchToPassenger();

        await publishedPage();

        assert.equal(
            (await findCards(farRide)).length,
            0,
            "Another user's ride appeared in passenger published rides"
        );

        await driver.get(
            `${BASE_URL}/ride/${farRide.id}`
        );

        await verifyText("Ride Details");

        await verifyDescription(
            updatedDescription
        );

        for (const label of [
            "Edit Ride",
            "Cancel Ride",
            "Update Ride"
        ]) {

            const buttons = await driver.findElements(
                buttonLocator(label)
            );

            assert.equal(
                buttons.length,
                0,
                `Unauthorized action exposed: ${label}`
            );
        }

        assert.equal(
            await (
                await visible(
                    buttonLocator("Request to Join")
                )
            ).isEnabled(),
            true
        );

        console.log(
            "PASS: Passenger cannot access host action controls"
        );


        // ======================================
        // PHASE 8: DISMISS CANCELLATION
        // ======================================

        console.log(
            "\n--- Phase 8: Dismiss cancellation ---"
        );

        await switchToHost();

        card = await verifyFixtureIdentity(
            farRide
        );

        const activeBefore = await summaryCount(
            "Active Rides"
        );

        const totalBefore = await summaryCount(
            "Total Published Rides"
        );

        await clickElement(
            await cardButton(card, "Cancel Ride")
        );

        let confirmation = await driver.wait(
            until.alertIsPresent(),
            WAIT
        );

        const confirmationText =
            await confirmation.getText();

        await confirmation.dismiss();

        assert.ok(
            confirmationText.includes(
                "Are you sure you want to cancel this ride?"
            )
        );

        await publishedPage();

        card = await findCard(farRide);

        assert.equal(
            await cardStatus(card),
            "ACTIVE"
        );

        assert.equal(
            await summaryCount("Active Rides"),
            activeBefore
        );

        console.log(
            "PASS: Dismissing confirmation preserved ACTIVE status"
        );


        // ======================================
        // PHASE 9: ACTUAL RIDE CANCELLATION
        // ======================================

        console.log(
            "\n--- Phase 9: Actual ride cancellation ---"
        );

        card = await verifyFixtureIdentity(
            farRide
        );

        assert.ok(
            await remainingMinutes(farRide) > 60
        );

        assert.equal(
            await cardValue(card, "Total Requests"),
            "0",
            "Unexpected passenger requests. Stop cancellation."
        );

        await clickElement(
            await cardButton(card, "Cancel Ride")
        );

        confirmation = await driver.wait(
            until.alertIsPresent(),
            WAIT
        );

        const actualConfirmation =
            await confirmation.getText();

        if (
            !actualConfirmation.includes(
                "Are you sure you want to cancel this ride?"
            )
        ) {

            await confirmation.dismiss();

            throw new Error(
                "Unexpected cancellation confirmation"
            );
        }

        await confirmation.accept();

        const resultAlert = await driver.wait(
            until.alertIsPresent(),
            60000
        );

        const resultMessage =
            await resultAlert.getText();

        await resultAlert.accept();

        assert.equal(
            resultMessage,
            "Ride cancelled successfully."
        );

        console.log(
            "PASS:",
            resultMessage
        );

        await driver.wait(async () => {

            try {

                const currentCard =
                    await findCard(farRide);

                return (
                    await cardStatus(currentCard)
                ) === "CANCELLED";

            } catch (error) {

                return false;
            }

        }, 60000, "Cancelled status not displayed");

        await publishedPage();

        card = await findCard(farRide);

        assert.equal(
            await cardStatus(card),
            "CANCELLED"
        );

        assert.equal(
            await summaryCount("Active Rides"),
            activeBefore - 1
        );

        assert.equal(
            await summaryCount("Total Published Rides"),
            totalBefore
        );

        assert.equal(
            await (
                await cardButton(card, "Edit Ride")
            ).isEnabled(),
            false
        );

        assert.equal(
            await (
                await cardButton(card, "Cancel Ride")
            ).isEnabled(),
            false
        );

        console.log(
            "PASS: Ride status changed to CANCELLED"
        );

        console.log(
            "PASS: Active ride count decreased by one"
        );

        console.log(
            "PASS: Cancelled ride retained in history"
        );

        console.log(
            "PASS: Inactive ride actions disabled"
        );

        console.log(
            "CANCELLED FIXTURE ID:",
            farRide.id
        );


        // ======================================
        // PHASE 10: CANCELLATION PERSISTENCE
        // ======================================

        console.log(
            "\n--- Phase 10: Cancellation persistence ---"
        );

        await driver.navigate().refresh();

        await verifyText("My Published Rides");

        card = await findCard(farRide);

        assert.equal(
            await cardStatus(card),
            "CANCELLED"
        );

        await switchToPassenger();

        await driver.get(
            `${BASE_URL}/ride/${farRide.id}`
        );

        await verifyText("Ride Details");

        const unavailableButton = await visible(
            buttonLocator("Ride Unavailable")
        );

        assert.equal(
            await unavailableButton.isEnabled(),
            false
        );

        console.log(
            "PASS: Cancelled ride unavailable to passenger"
        );

        console.log(
            "PASS: Cancellation persisted after refresh"
        );


        // ======================================
        // PHASE 11: ONE-HOUR FIXTURE CREATION
        // ======================================

        console.log(
            "\n--- Phase 11: One-hour restriction fixture ---"
        );

        await switchToHost();

        const departure = await driver.executeScript(
            `
            const date = new Date(
                Date.now() + 45 * 60 * 1000
            );

            const year = date.getFullYear();

            const month = String(
                date.getMonth() + 1
            ).padStart(2, "0");

            const day = String(
                date.getDate()
            ).padStart(2, "0");

            const hours = String(
                date.getHours()
            ).padStart(2, "0");

            const minutes = String(
                date.getMinutes()
            ).padStart(2, "0");

            return {
                date: year + "-" + month + "-" + day,
                time: hours + ":" + minutes
            };
            `
        );

        const nearRide = {
            source,
            destination,
            date: departure.date,
            time: departure.time,
            description: "Selenium TC-18 One Hour Fixture"
        };

        await createFixture(nearRide);

        console.log(
            "ONE-HOUR FIXTURE ID:",
            nearRide.id
        );

        card = await verifyFixtureIdentity(
            nearRide
        );

        const minutesLeft =
            await remainingMinutes(nearRide);

        console.log(
            "Minutes until departure:",
            minutesLeft.toFixed(2)
        );

        assert.ok(
            minutesLeft > 0 &&
            minutesLeft <= 60,
            "Fixture must depart within the next hour"
        );


        // ======================================
        // PHASE 12: ONE-HOUR RESTRICTIONS
        // ======================================

        console.log(
            "\n--- Phase 12: One-hour restrictions ---"
        );

        const cancelEnabled = await (
            await cardButton(card, "Cancel Ride")
        ).isEnabled();

        const editEnabled = await (
            await cardButton(card, "Edit Ride")
        ).isEnabled();

        const failures = [];

        if (cancelEnabled) {

            failures.push(
                "FR-09: Cancel Ride remains enabled within one hour"
            );

            console.log(
                "FAIL: Cancellation restriction"
            );

        } else {

            console.log(
                "PASS: Cancellation disabled within one hour"
            );

            assert.ok(
                (await card.getText()).includes(
                    "Rides cannot be cancelled within 1 hour of departure."
                ),
                "Cancellation restriction explanation missing"
            );

            console.log(
                "PASS: Cancellation restriction message"
            );
        }

        if (editEnabled) {

            failures.push(
                "FR-09: Edit Ride remains enabled within one hour of departure"
            );

            console.log(
                "FAIL: Editing restriction"
            );

        } else {

            console.log(
                "PASS: Editing disabled within one hour"
            );
        }


        // ======================================
        // FINAL SUMMARY
        // ======================================

        console.log(
            "\n--- TC-18 Final Summary ---"
        );

        console.log(
            "PASS: Host action eligibility above one hour"
        );

        console.log(
            "PASS: Edit form prefilled correctly"
        );

        console.log(
            "PASS: Unsaved changes discarded"
        );

        console.log(
            "PASS: Actual ride update"
        );

        console.log(
            "PASS: Updated capacity and description"
        );

        console.log(
            "PASS: Update persistence"
        );

        console.log(
            "PASS: Passenger ownership restrictions"
        );

        console.log(
            "PASS: Cancellation confirmation dismissal"
        );

        console.log(
            "PASS: Actual ride cancellation"
        );

        console.log(
            "PASS: Cancelled status and summary counts"
        );

        console.log(
            "PASS: Inactive action controls"
        );

        console.log(
            "PASS: Cancellation persistence"
        );

        console.log(
            "PASS: Cancelled ride unavailable to passenger"
        );

        console.log(
            "\nFixture information:"
        );

        console.log(JSON.stringify({
            cancelledRideId: farRide.id,
            cancelledRideDate: farRide.date,
            cancelledRideTime: farRide.time,
            nearDepartureRideId: nearRide.id,
            nearDepartureDate: nearRide.date,
            nearDepartureTime: nearRide.time,
            minutesUntilDeparture: minutesLeft,
            cancelEnabledWithinOneHour: cancelEnabled,
            editEnabledWithinOneHour: editEnabled
        }, null, 2));

        console.log(
            "Original Car and Bike fixtures preserved"
        );

        if (failures.length > 0) {

            console.log(
                "\nConfirmed requirement violations:"
            );

            for (const failure of failures) {
                console.log(failure);
            }
        }

        assert.equal(
            failures.length,
            0,
            failures.join("\n")
        );

        console.log(
            "TC-18 completed successfully"
        );
    });

});