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
            By.css("main .bg-red-100.text-red-700")
        );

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

        await openProfile();

        const licenseStatus = await getLicenseStatus();

        console.log(
            "Current license status:",
            licenseStatus
        );

        await openCreateRide();

        for (const heading of [
            "Journey Details",
            "Vehicle Details",
            "Cost Details"
        ]) {

            await verifyText(heading);
        }

        const requiredFields = [
            "source",
            "destination",
            "date",
            "time",
            "totalSeats",
            "vehicle",
            "vehicleType",
            "fuelType"
        ];

        for (const name of requiredFields) {

            const element = await visible(
                field(name)
            );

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
                "Required control verified:",
                name
            );
        }

        for (const name of [
            "vehicleMileage",
            "vehicleNumber",
            "fuelCostEstimate",
            "description"
        ]) {

            await visible(field(name));
        }

        await visible(
            buttonLocator("Publish Ride")
        );

        await visible(
            buttonLocator("Calculate Route")
        );

        await visible(
            buttonLocator("Estimate Fuel Cost")
        );

        await click(
            buttonLocator("Cancel")
        );

        await verifyPath("/student-dashboard");

        console.log(
            "PASS: Cancel returns to dashboard"
        );

        console.log(
            "PASS: Create Ride interface verified"
        );

        // License eligibility is enforced during
        // publication rather than on page entry.
        // Do not submit a valid ride without approval.

        console.log(
            "BLOCKED: License-based publication restriction requires a controlled submission test."
        );

        this.skip();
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

        await openPublishedRides();

        const total = await summaryCount(
            "Total Published Rides"
        );

        const active = await summaryCount(
            "Active Rides"
        );

        const requests = await summaryCount(
            "Total Received Requests"
        );

        assert.ok(active <= total);

        console.log(
            "Total published rides:", total
        );

        console.log(
            "Active rides:", active
        );

        console.log(
            "Total received requests:", requests
        );

        await verifyText("Your Rides");

        await visible(
            By.linkText("+ Create New Ride")
        );

        const cards = await getRideCards();

        assert.equal(
            cards.length,
            total,
            "Ride card count differs from summary"
        );

        // Empty-state scenario

        if (total === 0) {

            await verifyText(
                "No rides published yet"
            );

            await click(
                By.linkText(
                    "Create Your First Ride"
                )
            );

            await verifyPath("/create-ride");

            await verifyText("Create a Ride");

            console.log(
                "PASS: Published rides empty state and navigation"
            );

            console.log(
                "BLOCKED: Ride card verification requires published rides."
            );

            this.skip();
        }

        // Existing ride-card scenario

        for (const card of cards) {

            const status = await cardStatus(card);

            console.log(
                "Ride status:", status
            );

            const cardText = await card.getText();

            for (const label of [
                "FROM",
                "TO",
                "Travel Date",
                "Departure",
                "Available Seats",
                "Approx. Fuel Cost",
                "Total Requests",
                "Pending Requests"
            ]) {

                assert.ok(
                    cardText.includes(label),
                    `Missing ride detail: ${label}`
                );
            }

            const seats = await cardDetail(
                card,
                "Available Seats"
            );

            assert.match(
                seats,
                /^\d+\/\d+$/
            );

            const [available, capacity] =
                seats.split("/").map(Number);

            assert.ok(
                available >= 0 &&
                available <= capacity
            );

            for (const action of [
                "View Ride →",
                "Edit Ride",
                "Cancel Ride",
                "Manage Requests"
            ]) {

                const control = await cardButton(
                    card,
                    action
                );

                assert.equal(
                    await control.isDisplayed(),
                    true
                );
            }

            if (status !== "ACTIVE") {

                assert.equal(
                    await (
                        await cardButton(
                            card,
                            "Edit Ride"
                        )
                    ).isEnabled(),
                    false
                );

                assert.equal(
                    await (
                        await cardButton(
                            card,
                            "Cancel Ride"
                        )
                    ).isEnabled(),
                    false
                );
            }

            console.log(
                "PASS: Published ride card verified"
            );
        }

        await click(
            By.linkText("+ Create New Ride")
        );

        await verifyPath("/create-ride");

        await verifyText("Create a Ride");
    });


    // ======================================
    // TC-18
    // EDIT AND CANCELLATION RESTRICTIONS
    // ======================================

    it("TC-18: Should enforce ride editing and cancellation departure restrictions", async function () {

        await openPublishedRides();

        const cards = await getRideCards();

        if (cards.length === 0) {

            console.log(
                "BLOCKED: No published rides available"
            );

            this.skip();
        }

        let eligibleRideIndex = -1;

        let aboveOneHour = 0;
        let withinOneHour = 0;
        let departedRides = 0;
        let inactiveRides = 0;

        for (let index = 0; index < cards.length; index++) {

            const card = cards[index];

            const status = await cardStatus(card);

            const editButton = await cardButton(
                card,
                "Edit Ride"
            );

            const cancelButton = await cardButton(
                card,
                "Cancel Ride"
            );

            if (status !== "ACTIVE") {

                inactiveRides++;

                assert.equal(
                    await editButton.isEnabled(),
                    false
                );

                assert.equal(
                    await cancelButton.isEnabled(),
                    false
                );

                console.log(
                    "PASS: Inactive ride actions disabled"
                );

                continue;
            }

            const date = await cardDetail(
                card,
                "Travel Date"
            );

            const time = await cardDetail(
                card,
                "Departure"
            );

            const remainingMs = await driver.executeScript(
                `
                const date = new Date(arguments[0]);

                const parts =
                    arguments[1].split(":").map(Number);

                date.setHours(
                    parts[0],
                    parts[1],
                    0,
                    0
                );

                return date.getTime() - Date.now();
                `,
                date,
                time
            );

            assert.ok(
                Number.isFinite(remainingMs),
                "Invalid displayed departure details"
            );

            const remainingMinutes =
                remainingMs / 60000;

            console.log(
                "Minutes until departure:",
                remainingMinutes.toFixed(2)
            );

            if (remainingMs > 60 * 60 * 1000) {

                aboveOneHour++;

                assert.equal(
                    await cancelButton.isEnabled(),
                    true
                );

                assert.equal(
                    await editButton.isEnabled(),
                    true
                );

                eligibleRideIndex = index;

                console.log(
                    "PASS: Actions enabled more than one hour before departure"
                );

            } else {

                if (remainingMs <= 0) {

                    departedRides++;

                } else {

                    withinOneHour++;
                }

                assert.equal(
                    await cancelButton.isEnabled(),
                    false,
                    "Cancellation must be restricted"
                );

                console.log(
                    "PASS: Cancellation restricted"
                );

                // FR-09 requires editing restrictions
                // as well as cancellation restrictions.

                assert.equal(
                    await editButton.isEnabled(),
                    false,
                    "FR-09 violation: Edit Ride remains enabled within one hour of departure or after departure"
                );
            }
        }

        // Verify edit form and cancellation confirmation
        // without changing the actual ride.

        if (eligibleRideIndex >= 0) {

            const card = cards[eligibleRideIndex];

            const locations = await card.findElements(
                By.css("h3")
            );

            const source =
                await locations[0].getText();

            const destination =
                await locations[1].getText();

            await clickElement(
                await cardButton(
                    card,
                    "Edit Ride"
                )
            );

            await verifyPath("/create-ride");

            await verifyText("Edit Ride");

            assert.equal(
                await getValue("source"),
                source
            );

            assert.equal(
                await getValue("destination"),
                destination
            );

            await visible(
                buttonLocator("Update Ride")
            );

            console.log(
                "PASS: Edit form displays existing ride details"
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

            const refreshedCards =
                await getRideCards();

            const refreshedCard =
                refreshedCards[eligibleRideIndex];

            await clickElement(
                await cardButton(
                    refreshedCard,
                    "Cancel Ride"
                )
            );

            const confirmation = await driver.wait(
                until.alertIsPresent(),
                WAIT
            );

            const message =
                await confirmation.getText();

            // Dismiss immediately so the ride
            // is not actually cancelled.

            await confirmation.dismiss();

            assert.ok(
                message.includes(
                    "Are you sure you want to cancel this ride?"
                )
            );

            console.log(
                "PASS: Cancellation confirmation displayed and dismissed"
            );
        }

        console.log(
            "Above one hour:", aboveOneHour
        );

        console.log(
            "Within one hour:", withinOneHour
        );

        console.log(
            "Departed rides:", departedRides
        );

        console.log(
            "Inactive rides:", inactiveRides
        );

        console.log(
            "NOTE: Exact 60-minute boundary requires controlled test data."
        );

        // Do not mark complete boundary coverage
        // as passed when the necessary data is absent.

        if (
            aboveOneHour === 0 ||
            withinOneHour === 0
        ) {

            console.log(
                "BLOCKED: Additional departure-time test data required."
            );

            this.skip();
        }
    });

});