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

const BASE_URL = (process.env.BASE_URL || "")
    .replace(/\/+$/, "");

const RIDE_ID = process.env.TEST_RIDE_ID;

const PASSENGER_A = {
    id: process.env.REG_STUDENT_ID,
    password: process.env.REG_STUDENT_PASSWORD,
    label: "Passenger A"
};

const HOST = {
    id: process.env.HOST_STUDENT_ID,
    password: process.env.HOST_STUDENT_PASSWORD,
    label: "Host"
};

const PASSENGER_C = {
    id: process.env.SECOND_STUDENT_ID,
    password: process.env.SECOND_STUDENT_PASSWORD,
    label: "Passenger C"
};

const ALLOW_MUTATIONS =
    process.env.ALLOW_RIDE_REQUEST_TESTS === "true";

const WAIT = 30000;

let driver;

// ==========================================
// GENERAL HELPER FUNCTIONS
// ==========================================

function exactText(text) {

    return By.xpath(
        `//*[normalize-space(.)='${text}']`
    );
}

function buttonLocator(text) {

    return By.xpath(
        `//button[normalize-space(.)='${text}']`
    );
}

async function visible(locator) {

    return await driver.wait(async () => {

        try {

            const elements =
                await driver.findElements(locator);

            for (const element of elements) {

                if (await element.isDisplayed()) {

                    return element;
                }
            }

            return false;

        } catch (err) {

            if (
                err instanceof
                error.StaleElementReferenceError
            ) {

                return false;
            }

            throw err;
        }

    }, WAIT, `Element not visible: ${locator}`);
}

async function isVisible(locator) {

    for (let attempt = 0; attempt < 5; attempt++) {

        try {

            const elements =
                await driver.findElements(locator);

            for (const element of elements) {

                if (await element.isDisplayed()) {

                    return true;
                }
            }

            return false;

        } catch (err) {

            if (
                !(err instanceof
                    error.StaleElementReferenceError)
            ) {

                throw err;
            }

            await driver.sleep(300);
        }
    }

    throw new Error(
        "Unable to inspect element after stale-element retries"
    );
}

async function verifyText(text) {

    await visible(exactText(text));

    console.log(`Verified: ${text}`);
}

async function scroll(element) {

    await driver.executeScript(
        "arguments[0].scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});",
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

    await clickElement(
        await visible(locator)
    );
}

async function fill(locator, value) {

    const element = await visible(locator);

    await scroll(element);

    await element.sendKeys(
        Key.chord(Key.CONTROL, "a"),
        Key.BACK_SPACE
    );

    await element.sendKeys(value);

    assert.strictEqual(
        await element.getAttribute("value"),
        value
    );
}

async function verifyPath(path) {

    await driver.wait(async () => {

        const url = await driver.getCurrentUrl();

        return new URL(url).pathname === path;

    }, WAIT);
}

async function verifyNoPageError() {

    const retryButtons =
        await driver.findElements(
            By.xpath(
                "//main//button[normalize-space()='Try Again' or normalize-space()='Retry']"
            )
        );

    for (const button of retryButtons) {

        if (await button.isDisplayed()) {

            const main = await visible(
                By.tagName("main")
            );

            assert.fail(
                `Page loading error: ${await main.getText()}`
            );
        }
    }
}

function normalize(value) {

    return String(value)
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

// ==========================================
// BROWSER AND LOGIN
// ==========================================

async function login(account) {

    if (driver) {

        await driver.quit();

        driver = null;
    }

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

    console.log(
        `${account.label} login successful`
    );
}

// ==========================================
// READ ACCOUNT EMAIL FROM PROFILE
// ==========================================

async function getAccountEmail() {

    await driver.get(`${BASE_URL}/profile`);

    const locator = By.css(
        'input[name="email"]'
    );

    const email = await driver.wait(async () => {

        try {

            const input = await visible(locator);

            const value =
                await input.getAttribute("value");

            return value && value.includes("@")
                ? value
                : false;

        } catch (err) {

            if (
                err instanceof
                error.StaleElementReferenceError
            ) {

                return false;
            }

            throw err;
        }

    }, WAIT);

    return email;
}

// ==========================================
// RIDE DETAILS HELPERS
// ==========================================

async function openRide(id = RIDE_ID) {

    await driver.get(
        `${BASE_URL}/ride/${id}`
    );

    await verifyPath(`/ride/${id}`);

    await driver.wait(async () => {

        return (
            await isVisible(
                exactText("Ride Details")
            ) ||
            await isVisible(
                exactText("Ride Not Found")
            )
        );

    }, WAIT);

    assert.ok(
        await isVisible(
            exactText("Ride Details")
        ),
        "Controlled ride could not be opened"
    );
}

async function getFieldValue(label) {

    const element = await visible(
        By.xpath(
            `//main//p[normalize-space(.)='${label}']/following-sibling::*[1]`
        )
    );

    return (await element.getText()).trim();
}

async function getSeats() {

    const value = await getFieldValue(
        "Available Seats"
    );

    const match = value.match(
        /^(\d+)\s*\/\s*(\d+)$/
    );

    assert.ok(
        match,
        `Invalid seat information: ${value}`
    );

    const available = Number(match[1]);

    const total = Number(match[2]);

    assert.ok(
        available >= 0 &&
        available <= total &&
        total >= 1
    );

    return {
        available,
        total
    };
}

async function getRideInformation() {

    const hostSection = await visible(
        By.xpath(
            "//section[.//h2[normalize-space()='Ride Host Information']]"
        )
    );

    const hostName = await hostSection
        .findElement(By.tagName("h3"))
        .getText();

    return {

        source: await getFieldValue(
            "Starting Point"
        ),

        destination: await getFieldValue(
            "Destination"
        ),

        date: await getFieldValue(
            "Travel Date"
        ),

        time: await getFieldValue(
            "Departure Time"
        ),

        hostName: hostName.trim()
    };
}

async function verifyRequestDisabled(label) {

    const button = await visible(
        buttonLocator(label)
    );

    assert.strictEqual(
        await button.isEnabled(),
        false,
        `${label} button must be disabled`
    );

    console.log(
        `PASS: ${label} restriction`
    );
}

// ==========================================
// REQUEST CARD LOCATORS
// ==========================================

const PASSENGER_CARDS = By.xpath(
    "//main//div[contains(concat(' ',normalize-space(@class),' '),' rounded-xl ') and contains(concat(' ',normalize-space(@class),' '),' p-6 ') and .//p[normalize-space()='RIDE HOST']]"
);

const HOST_CARDS = By.xpath(
    "//main//div[contains(concat(' ',normalize-space(@class),' '),' rounded-xl ') and contains(concat(' ',normalize-space(@class),' '),' p-6 ') and .//p[normalize-space()='REQUESTED RIDE']]"
);

const PUBLISHED_CARDS = By.xpath(
    "//main//div[contains(concat(' ',normalize-space(@class),' '),' rounded-xl ') and contains(concat(' ',normalize-space(@class),' '),' p-6 ') and .//button[normalize-space()='Manage Requests']]"
);

const VALID_STATUSES = [
    "PENDING",
    "ACCEPTED",
    "REJECTED",
    "CANCELLED"
];

async function getStatus(card) {

    const statusElements =
        await card.findElements(
            By.xpath(
                ".//span[normalize-space()='PENDING' or normalize-space()='ACCEPTED' or normalize-space()='REJECTED' or normalize-space()='CANCELLED']"
            )
        );

    assert.strictEqual(
        statusElements.length,
        1,
        "Request status is missing or ambiguous"
    );

    const status = (
        await statusElements[0].getText()
    ).trim();

    assert.ok(
        VALID_STATUSES.includes(status)
    );

    return status;
}

async function getCardField(card, label) {

    const element = await card.findElement(
        By.xpath(
            `.//p[normalize-space(.)='${label}']/following-sibling::*[1]`
        )
    );

    return (await element.getText()).trim();
}

async function cardButton(card, label) {

    const elements = await card.findElements(
        By.xpath(
            `.//button[normalize-space(.)='${label}']`
        )
    );

    return elements.length > 0
        ? elements[0]
        : null;
}

async function readSummary(label) {

    const element = await visible(
        By.xpath(
            `//main//p[normalize-space(.)='${label}']/following-sibling::h2[1]`
        )
    );

    const value = Number(
        await element.getText()
    );

    assert.ok(
        Number.isInteger(value) && value >= 0,
        `Invalid summary count: ${label}`
    );

    return value;
}

// ==========================================
// WAIT FOR REQUEST LISTS
// ==========================================

async function openPassengerRequests() {

    await driver.get(
        `${BASE_URL}/my-ride-requests`
    );

    await verifyPath("/my-ride-requests");

    await verifyText("My Ride Requests");

    await driver.wait(async () => {

        return !(await isVisible(
            exactText(
                "Loading your ride requests..."
            )
        ));

    }, WAIT);

    await verifyNoPageError();

    await driver.wait(async () => {

        const cards = await driver.findElements(
            PASSENGER_CARDS
        );

        return (
            cards.length > 0 ||
            await isVisible(
                exactText("No ride requests yet")
            )
        );

    }, WAIT);

    return await driver.findElements(
        PASSENGER_CARDS
    );
}

async function openHostRequests() {

    await driver.get(
        `${BASE_URL}/ride-requests`
    );

    await verifyPath("/ride-requests");

    await verifyText("Manage Ride Requests");

    await verifyNoPageError();

    await verifyText("Passenger Requests");

    return await driver.findElements(
        HOST_CARDS
    );
}

// ==========================================
// NORMALIZE DISPLAYED DATE AND TIME
// ==========================================

function dateKey(value) {

    const text = normalize(value);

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

    const match = text.match(
        /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/
    );

    assert.ok(
        match,
        `Unrecognized date format: ${value}`
    );

    const day = match[1].padStart(2, "0");

    const month = months[
        match[2].substring(0, 3)
    ];

    const year = match[3];

    assert.ok(
        month,
        `Invalid month: ${value}`
    );

    return `${year}-${month}-${day}`;
}
function timeKey(value) {

    const text = normalize(value);

    const match = text.match(
        /^(\d{1,2}):(\d{2})\s*(am|pm)?$/
    );

    if (!match) {

        return text;
    }

    let hour = Number(match[1]);

    const minute = match[2];

    const period = match[3];

    if (period) {

        hour = hour % 12;

        if (period === "pm") {

            hour += 12;
        }
    }

    return `${String(hour).padStart(2, "0")}:${minute}`;
}

// ==========================================
// MATCH CONTROLLED RIDE
// ==========================================

async function matchesRide(
    card,
    ride,
    timeLabel
) {

    const source = await getCardField(
        card,
        "FROM"
    );

    const destination = await getCardField(
        card,
        "TO"
    );

    const date = await getCardField(
        card,
        "Travel Date"
    );

    const time = await getCardField(
        card,
        timeLabel
    );

    return (

        normalize(source) ===
            normalize(ride.source) &&

        normalize(destination) ===
            normalize(ride.destination) &&

        dateKey(date) ===
            dateKey(ride.date) &&

        timeKey(time) ===
            timeKey(ride.time)
    );
}

async function findPassengerCard(
    ride,
    expectedStatus
) {

    const cards = await openPassengerRequests();

    const matches = [];

    for (const card of cards) {

        if (
            !(await matchesRide(
                card,
                ride,
                "Departure Time"
            ))
        ) {

            continue;
        }

        const hostName = await card
            .findElement(By.tagName("h3"))
            .getText();

        if (
            normalize(hostName) !==
            normalize(ride.hostName)
        ) {

            continue;
        }

        if (
            expectedStatus &&
            await getStatus(card) !== expectedStatus
        ) {

            continue;
        }

        matches.push(card);
    }

    assert.ok(
        matches.length <= 1,
        "Multiple matching request cards found"
    );

    return matches[0] || null;
}

async function verifyPassengerCardPath(card) {

    const button = await cardButton(
        card,
        "View Ride"
    );

    assert.ok(
        button,
        "View Ride button missing"
    );

    await clickElement(button);

    await verifyPath(`/ride/${RIDE_ID}`);

    await verifyText("Ride Details");

    console.log(
        "PASS: Request belongs to the controlled ride"
    );
}

// ==========================================
// SUBMIT PASSENGER REQUEST
// ==========================================

async function submitRequest(account) {

    await login(account);

    await openRide();

    const ride = await getRideInformation();

    const before = await getSeats();

    assert.ok(
        before.available > 0,
        "Controlled ride has no available seats"
    );

    const existing = await findPassengerCard(
        ride
    );

    if (existing) {

        const status = await getStatus(existing);

        await verifyPassengerCardPath(existing);

        console.log(
            `${account.label} already has a ${status} request`
        );

        assert.strictEqual(
            status,
            "PENDING",
            "Existing request is not pending. Prepare a fresh controlled ride."
        );

        return {
            ride,
            newlySubmitted: false
        };
    }

    await openRide();

    const button = await visible(
        buttonLocator("Request to Join")
    );

    assert.ok(
        await button.isEnabled(),
        "Available ride request button is disabled"
    );

    assert.ok(
        ALLOW_MUTATIONS,
        "Ride request modifications are disabled"
    );

    await clickElement(button);

    await verifyText(
        "✓ Request submitted successfully!"
    );

    await verifyText(
        "Your request has been saved. Waiting for the host to respond."
    );

    console.log(
        `PASS: ${account.label} request submitted`
    );

    const pendingCard = await findPassengerCard(
        ride,
        "PENDING"
    );

    assert.ok(
        pendingCard,
        "Submitted request is not displayed as PENDING"
    );

    await verifyPassengerCardPath(pendingCard);

    const after = await getSeats();

    assert.strictEqual(
        after.available,
        before.available,
        "Pending request incorrectly reduced available seats"
    );

    console.log(
        `PASS: Pending request preserved seats ${before.available}/${before.total}`
    );

    return {
        ride,
        newlySubmitted: true
    };
}

// ==========================================
// VERIFY DUPLICATE REQUEST PREVENTION
// ==========================================

async function verifyDuplicateRequest(ride) {

    await openRide();

    const beforeCards =
        await openPassengerRequests();

    const beforeCount = beforeCards.length;

    await openRide();

    const requestButton =
        await driver.findElements(
            buttonLocator("Request to Join")
        );

    if (
        requestButton.length > 0 &&
        await requestButton[0].isEnabled()
    ) {

        await clickElement(requestButton[0]);

        const message = await visible(
            By.xpath(
                "//section[.//h2[normalize-space()='Interested in this ride?']]//p[contains(@class,'text-red-600')]"
            )
        );

        const text = await message.getText();

        assert.ok(
            /already|duplicate/i.test(text),
            `Unexpected duplicate request response: ${text}`
        );

        console.log(
            `Duplicate request response: ${text}`
        );

    } else {

        const section = await visible(
            By.xpath(
                "//section[.//h2[normalize-space()='Interested in this ride?']]"
            )
        );

        assert.ok(
            /already|pending|request submitted|request sent|waiting/i
                .test(await section.getText()),
            "No clear existing-request indication"
        );
    }

    const afterCards =
        await openPassengerRequests();

    assert.strictEqual(
        afterCards.length,
        beforeCount,
        "Duplicate request increased request count"
    );

    const pendingCard = await findPassengerCard(
        ride,
        "PENDING"
    );

    assert.ok(
        pendingCard,
        "Original pending request disappeared"
    );

    console.log(
        "PASS: Duplicate ride request prevented"
    );
}

// ==========================================
// OPTIONAL RESTRICTION FIXTURES
// ==========================================

async function verifyRestrictionFixtures() {

    const fixtures = [

        {
            id: process.env.TEST_FULL_RIDE_ID,
            label: "No Seats Available",
            name: "Full ride"
        },

        {
            id: process.env.TEST_EXPIRED_RIDE_ID,
            label: "Ride Expired",
            name: "Expired ride"
        },

        {
            id: process.env.TEST_CANCELLED_RIDE_ID,
            label: "Ride Unavailable",
            name: "Cancelled ride"
        }
    ];

    const missing = [];

    for (const fixture of fixtures) {

        if (!fixture.id) {

            missing.push(fixture.name);

            console.log(
                `BLOCKED SUBCHECK: ${fixture.name} fixture unavailable`
            );

            continue;
        }

        assert.ok(
            /^[a-f0-9]{24}$/i.test(fixture.id),
            "Invalid restriction fixture ride ID"
        );

        assert.notStrictEqual(
            fixture.id,
            RIDE_ID,
            "Restriction fixture must be a separate ride"
        );

        await openRide(fixture.id);

        await verifyRequestDisabled(
            fixture.label
        );
    }

    return missing;
}

// ==========================================
// VERIFY PASSENGER HISTORY
// ==========================================

async function verifyPassengerHistory() {

    const cards = await openPassengerRequests();

    const counts = {

        PENDING: 0,
        ACCEPTED: 0,
        REJECTED: 0,
        CANCELLED: 0
    };

    for (const card of cards) {

        const status = await getStatus(card);

        counts[status]++;

        const host = await card
            .findElement(By.tagName("h3"))
            .getText();

        assert.ok(
            host.trim().length > 0
        );

        assert.notStrictEqual(
            host.trim(),
            "Host information unavailable"
        );

        await getCardField(card, "FROM");

        await getCardField(card, "TO");

        await getCardField(card, "Travel Date");

        await getCardField(card, "Departure Time");

        const viewButton = await cardButton(
            card,
            "View Ride"
        );

        assert.ok(
            viewButton,
            "View Ride button missing"
        );

        const cancelButton = await cardButton(
            card,
            "Cancel Request"
        );

        if (status === "PENDING") {

            assert.ok(
                cancelButton,
                "Pending request cancellation control missing"
            );

            assert.ok(
                await cancelButton.isEnabled()
            );
        }

        if (
            status === "REJECTED" ||
            status === "CANCELLED"
        ) {

            assert.strictEqual(
                cancelButton,
                null,
                `${status} request must not show Cancel Request`
            );
        }

        console.log(
            `PASS: ${status} request card verified`
        );
    }

    assert.strictEqual(
        await readSummary("Total Requests"),
        cards.length
    );

    assert.strictEqual(
        await readSummary("Pending Requests"),
        counts.PENDING
    );

    assert.strictEqual(
        await readSummary("Accepted Requests"),
        counts.ACCEPTED
    );

    assert.strictEqual(
        await readSummary("Cancelled Requests"),
        counts.CANCELLED
    );

    console.log(
        "PASS: Passenger request summary counts"
    );

    return counts;
}

// ==========================================
// VERIFY CANCELLATION CONFIRMATION
// WITHOUT ACTUALLY CANCELLING
// ==========================================

async function verifyCancelDismissal(
    ride,
    status
) {

    const card = await findPassengerCard(
        ride,
        status
    );

    assert.ok(card);

    const cancelButton = await cardButton(
        card,
        "Cancel Request"
    );

    assert.ok(
        cancelButton,
        "Cancellation control missing for controlled active ride"
    );

    await clickElement(cancelButton);

    const confirmation = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    assert.ok(
        /cancel.*ride request/i.test(
            await confirmation.getText()
        )
    );

    await confirmation.dismiss();

    console.log(
        "PASS: Cancellation confirmation dismissed"
    );

    const unchangedCard =
        await findPassengerCard(
            ride,
            status
        );

    assert.ok(
        unchangedCard,
        "Request status changed after dismissing cancellation"
    );

    console.log(
        "PASS: Request remained unchanged"
    );
}

// ==========================================
// HOST PUBLISHED RIDE NAVIGATION
// ==========================================

async function openControlledHostRequests(
    ride
) {

    await driver.get(
        `${BASE_URL}/my-published-rides`
    );

    await verifyText("My Published Rides");

    await verifyNoPageError();

    const cards = await driver.findElements(
        PUBLISHED_CARDS
    );

    const matches = [];

    for (const card of cards) {

        if (
            await matchesRide(
                card,
                ride,
                "Departure"
            )
        ) {

            matches.push(card);
        }
    }

    assert.strictEqual(
        matches.length,
        1,
        "Controlled published ride missing or ambiguous"
    );

    const viewButton = await cardButton(
        matches[0],
        "View Ride →"
    );

    assert.ok(viewButton);

    await clickElement(viewButton);

    await verifyPath(`/ride/${RIDE_ID}`);

    await verifyText("Ride Details");

    await verifyRequestDisabled(
        "Your Published Ride"
    );

    // Return and locate the same published ride.

    await driver.get(
        `${BASE_URL}/my-published-rides`
    );

    await verifyText("My Published Rides");

    await verifyNoPageError();

    const refreshedCards =
        await driver.findElements(
            PUBLISHED_CARDS
        );

    for (const card of refreshedCards) {

        if (
            await matchesRide(
                card,
                ride,
                "Departure"
            )
        ) {

            const manageButton =
                await cardButton(
                    card,
                    "Manage Requests"
                );

            assert.ok(manageButton);

            await clickElement(manageButton);

            await verifyPath("/ride-requests");

            await verifyText(
                "Manage Ride Requests"
            );

            await verifyNoPageError();

            console.log(
                "PASS: Manage Requests navigation"
            );

            return;
        }
    }

    assert.fail(
        "Controlled published ride could not be reopened"
    );
}

// ==========================================
// FIND HOST REQUEST BY PASSENGER EMAIL
// ==========================================

async function findHostCard(email, ride) {

    const cards = await driver.findElements(
        HOST_CARDS
    );

    const matches = [];

    for (const card of cards) {

        const paragraphs =
            await card.findElements(
                By.tagName("p")
            );

        let emailMatches = false;

        for (const paragraph of paragraphs) {

            if (
                normalize(
                    await paragraph.getText()
                ) === normalize(email)
            ) {

                emailMatches = true;

                break;
            }
        }

        if (
            emailMatches &&
            await matchesRide(
                card,
                ride,
                "Departure"
            )
        ) {

            matches.push(card);
        }
    }

    assert.strictEqual(
        matches.length,
        1,
        "Passenger request missing or ambiguous"
    );

    return matches[0];
}

// ==========================================
// VERIFY HOST REQUEST INFORMATION
// ==========================================

async function verifyHostCard(card) {

    const passengerName = await card
        .findElement(By.tagName("h3"))
        .getText();

    assert.ok(
        passengerName.trim().length > 0
    );

    assert.notStrictEqual(
        passengerName.trim(),
        "EcoPool Member"
    );

    const cardText = await card.getText();

    assert.ok(
        cardText.includes("Student"),
        "Student account type not displayed"
    );

    assert.ok(
        cardText.includes("Request submitted")
    );

    const seats = Number(
        await getCardField(
            card,
            "Available seats"
        )
    );

    assert.ok(
        Number.isInteger(seats) &&
        seats >= 0
    );

    console.log(
        "PASS: Host passenger information verified"
    );

    return seats;
}

// ==========================================
// VERIFY HOST SUMMARY COUNTS
// ==========================================

async function verifyHostSummary() {

    const cards = await driver.findElements(
        HOST_CARDS
    );

    let pending = 0;

    let accepted = 0;

    let rejected = 0;

    for (const card of cards) {

        const status = await getStatus(card);

        if (status === "PENDING") {

            pending++;
        }

        if (status === "ACCEPTED") {

            accepted++;
        }

        if (status === "REJECTED") {

            rejected++;
        }
    }

    assert.strictEqual(
        await readSummary("Total Requests"),
        cards.length
    );

    assert.strictEqual(
        await readSummary("Pending Requests"),
        pending
    );

    assert.strictEqual(
        await readSummary("Accepted Requests"),
        accepted
    );

    await verifyText(`${rejected} rejected`);

    console.log(
        "PASS: Host request summary counts"
    );
}

// ==========================================
// ACCEPT OR REJECT PASSENGER REQUEST
// ==========================================

async function processHostRequest(
    email,
    ride,
    action
) {

    const expectedStatus =
        action === "ACCEPT"
            ? "ACCEPTED"
            : "REJECTED";

    const buttonLabel =
        action === "ACCEPT"
            ? "Accept Request"
            : "Reject Request";

    const card = await findHostCard(
        email,
        ride
    );

    const status = await getStatus(card);

    const seatsBefore =
        await verifyHostCard(card);

    if (status === expectedStatus) {

        console.log(
            `NOTE: Request already ${expectedStatus}; action not repeated`
        );

        return false;
    }

    assert.strictEqual(
        status,
        "PENDING",
        "Only pending requests should be processed"
    );

    const acceptButton = await cardButton(
        card,
        "Accept Request"
    );

    const rejectButton = await cardButton(
        card,
        "Reject Request"
    );

    assert.ok(acceptButton);

    assert.ok(rejectButton);

    if (action === "ACCEPT") {

        assert.ok(
            seatsBefore > 0,
            "No seats available for acceptance"
        );
    }

    const button = await cardButton(
        card,
        buttonLabel
    );

    assert.ok(
        await button.isEnabled()
    );

    assert.ok(ALLOW_MUTATIONS);

    await clickElement(button);

    const confirmation = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    assert.ok(
        new RegExp(
            action.toLowerCase(),
            "i"
        ).test(await confirmation.getText())
    );

    await confirmation.accept();

    const result = await driver.wait(
        until.alertIsPresent(),
        WAIT
    );

    const message = await result.getText();

    await result.accept();

    const expectedMessage =
        action === "ACCEPT"
            ? "Passenger request accepted successfully!"
            : "Passenger request rejected successfully!";

    assert.strictEqual(
        message,
        expectedMessage
    );

    console.log(
        `PASS: ${message}`
    );

    await driver.wait(async () => {

        try {

            const updatedCard =
                await findHostCard(
                    email,
                    ride
                );

            return (
                await getStatus(updatedCard)
            ) === expectedStatus;

        } catch (err) {

            if (
                err instanceof
                    error.StaleElementReferenceError ||
                err instanceof
                    assert.AssertionError
            ) {

                return false;
            }

            throw err;
        }

    }, WAIT);

    const updatedCard = await findHostCard(
        email,
        ride
    );

    assert.strictEqual(
        await getStatus(updatedCard),
        expectedStatus
    );

    const seatsAfter = Number(
        await getCardField(
            updatedCard,
            "Available seats"
        )
    );

    const expectedSeats =
        action === "ACCEPT"
            ? seatsBefore - 1
            : seatsBefore;

    assert.strictEqual(
        seatsAfter,
        expectedSeats,
        "Incorrect seat availability after request action"
    );

    assert.strictEqual(
        await cardButton(
            updatedCard,
            "Accept Request"
        ),
        null
    );

    assert.strictEqual(
        await cardButton(
            updatedCard,
            "Reject Request"
        ),
        null
    );

    console.log(
        `PASS: Status changed to ${expectedStatus}`
    );

    console.log(
        `PASS: Available seats ${seatsBefore} → ${seatsAfter}`
    );

    console.log(
        "PASS: Processed request action buttons removed"
    );

    await verifyHostSummary();

    return true;
}

// ==========================================
// TEST SUITE
// ==========================================

describe(
    "EcoPool - Ride Request Management UI Testing",
    function () {

        this.timeout(300000);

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

            for (const account of [
                PASSENGER_A,
                HOST,
                PASSENGER_C
            ]) {

                assert.ok(
                    account.id,
                    `${account.label} ID missing`
                );

                assert.ok(
                    account.password,
                    `${account.label} password missing`
                );
            }

            const uniqueIds = new Set([

                normalize(PASSENGER_A.id),

                normalize(HOST.id),

                normalize(PASSENGER_C.id)
            ]);

            assert.strictEqual(
                uniqueIds.size,
                3,
                "Three different Student accounts are required"
            );

            assert.ok(
                ALLOW_MUTATIONS,
                "Set ALLOW_RIDE_REQUEST_TESTS=true"
            );

            console.log(
                "Environment configuration verified"
            );

            console.log(
                "Three distinct Student accounts configured"
            );

            console.log(
                `Controlled ride: ${RIDE_ID}`
            );
        });

        afterEach(async function () {

            if (driver) {

                await driver.quit();

                driver = null;
            }
        });

        // ======================================
        // TC-24 — REQUEST SUBMISSION
        // ======================================

                it(
            "TC-24: Should submit ride requests and enforce request restrictions",
            async function () {

                this.timeout(300000);

                const BIKE_ID =
                    process.env.TEST_BIKE_RIDE_ID;

                const EXPIRED_ID =
                    process.env.TEST_EXPIRED_RIDE_ID;

                const CANCELLED_ID =
                    process.env.TEST_CANCELLED_RIDE_ID;

                // ======================================
                // ENVIRONMENT AND FIXTURE VALIDATION
                // ======================================

                for (const [name, id] of [
                    ["TEST_BIKE_RIDE_ID", BIKE_ID],
                    ["TEST_EXPIRED_RIDE_ID", EXPIRED_ID],
                    ["TEST_CANCELLED_RIDE_ID", CANCELLED_ID]
                ]) {

                    assert.ok(
                        id && /^[a-f0-9]{24}$/i.test(id),
                        `${name} missing or invalid`
                    );
                }

                assert.strictEqual(
                    new Set([
                        RIDE_ID,
                        BIKE_ID,
                        EXPIRED_ID,
                        CANCELLED_ID
                    ]).size,
                    4,
                    "All controlled fixtures must be distinct"
                );

                assert.ok(
                    ALLOW_MUTATIONS,
                    "Ride request modifications are disabled"
                );

                console.log(
                    "\n--- Controlled restriction fixtures ---"
                );

                console.log("Original ride:", RIDE_ID);
                console.log("Bike ride:", BIKE_ID);
                console.log("Expired ride:", EXPIRED_ID);
                console.log("Cancelled ride:", CANCELLED_ID);

                // ======================================
                // LOCAL HELPERS
                // ======================================

                async function verifyExactRequestPath(
                    card,
                    id
                ) {

                    const button = await cardButton(
                        card,
                        "View Ride"
                    );

                    assert.ok(
                        button,
                        "View Ride button missing"
                    );

                    await clickElement(button);

                    await verifyPath(`/ride/${id}`);

                    await verifyText("Ride Details");

                    console.log(
                        "PASS: Exact request ride ID verified:",
                        id
                    );
                }

                async function findBikePublishedCard(ride) {

                    await driver.get(
                        `${BASE_URL}/my-published-rides`
                    );

                    await verifyText(
                        "My Published Rides"
                    );

                    await verifyNoPageError();

                    const cards =
                        await driver.findElements(
                            PUBLISHED_CARDS
                        );

                    const matches = [];

                    for (const card of cards) {

                        if (
                            await matchesRide(
                                card,
                                ride,
                                "Departure"
                            )
                        ) {

                            matches.push(card);
                        }
                    }

                    assert.strictEqual(
                        matches.length,
                        1,
                        "Bike fixture missing or ambiguous"
                    );

                    return matches[0];
                }

                async function openBikeHostRequests(ride) {

                    let card =
                        await findBikePublishedCard(ride);

                    const viewButton =
                        await cardButton(
                            card,
                            "View Ride →"
                        );

                    assert.ok(viewButton);

                    await clickElement(viewButton);

                    await verifyPath(
                        `/ride/${BIKE_ID}`
                    );

                    await verifyText("Ride Details");

                    await verifyRequestDisabled(
                        "Your Published Ride"
                    );

                    card =
                        await findBikePublishedCard(ride);

                    const manageButton =
                        await cardButton(
                            card,
                            "Manage Requests"
                        );

                    assert.ok(manageButton);

                    await clickElement(manageButton);

                    await verifyPath(
                        "/ride-requests"
                    );

                    await verifyText(
                        "Manage Ride Requests"
                    );

                    await verifyNoPageError();

                    console.log(
                        "PASS: Bike-specific Manage Requests opened"
                    );
                }

                async function verifyRestriction(
                    id,
                    label,
                    name
                ) {

                    const beforeCards =
                        await openPassengerRequests();

                    const beforeCount =
                        beforeCards.length;

                    await openRide(id);

                    await verifyRequestDisabled(label);

                    const seatsBefore =
                        await getSeats();

                    if (id === BIKE_ID) {

                        assert.deepStrictEqual(
                            seatsBefore,
                            {
                                available: 0,
                                total: 1
                            },
                            "Full ride must have zero available seats"
                        );
                    }

                    if (id === EXPIRED_ID) {

                        const info =
                            await getRideInformation();

                        const date = dateKey(info.date);

                        const time = timeKey(info.time);

                        const departed =
                            await driver.executeScript(
                                `
                                const departure = new Date(
                                    arguments[0] +
                                    "T" +
                                    arguments[1] +
                                    ":00"
                                );

                                return (
                                    departure.getTime() <
                                    Date.now()
                                );
                                `,
                                date,
                                time
                            );

                        assert.strictEqual(
                            departed,
                            true,
                            "Expired fixture has not departed"
                        );
                    }

                    const requestButtons =
                        await driver.findElements(
                            buttonLocator(
                                "Request to Join"
                            )
                        );

                    for (const button of requestButtons) {

                        if (await button.isDisplayed()) {

                            assert.strictEqual(
                                await button.isEnabled(),
                                false,
                                `${name} exposes an enabled request button`
                            );
                        }
                    }

                    // Refresh and verify restriction persistence.

                    await driver.navigate().refresh();

                    await verifyText("Ride Details");

                    await verifyPath(`/ride/${id}`);

                    await verifyRequestDisabled(label);

                    assert.deepStrictEqual(
                        await getSeats(),
                        seatsBefore,
                        `${name} seat availability changed`
                    );

                    const afterCards =
                        await openPassengerRequests();

                    assert.strictEqual(
                        afterCards.length,
                        beforeCount,
                        `${name} restriction changed request count`
                    );

                    console.log(
                        `PASS: ${name} restriction persisted after refresh`
                    );

                    console.log(
                        `PASS: ${name} created no passenger request`
                    );
                }


                // ======================================
                // PHASE 1: HOST OWNERSHIP AND BASELINE
                // ======================================

                console.log(
                    "\n--- Phase 1: Host ownership and Bike baseline ---"
                );

                await login(HOST);

                await openRide(BIKE_ID);

                await verifyRequestDisabled(
                    "Your Published Ride"
                );

                const ride =
                    await getRideInformation();

                const initialSeats =
                    await getSeats();

                assert.deepStrictEqual(
                    initialSeats,
                    {
                        available: 1,
                        total: 1
                    },
                    "Bike fixture must initially have one available seat"
                );

                assert.strictEqual(
                    await getFieldValue("Vehicle"),
                    "Bike (Two-wheeler)"
                );

                const futureDeparture =
                    await driver.executeScript(
                        `
                        const departure = new Date(
                            arguments[0] +
                            "T" +
                            arguments[1] +
                            ":00"
                        );

                        return (
                            departure.getTime() >
                            Date.now()
                        );
                        `,
                        dateKey(ride.date),
                        timeKey(ride.time)
                    );

                assert.strictEqual(
                    futureDeparture,
                    true,
                    "Bike fixture has already departed"
                );

                const initialCard =
                    await findBikePublishedCard(ride);

                assert.strictEqual(
                    await getCardField(
                        initialCard,
                        "Total Requests"
                    ),
                    "0",
                    "Bike fixture already contains requests. Do not repeat mutations."
                );

                assert.strictEqual(
                    await getCardField(
                        initialCard,
                        "Pending Requests"
                    ),
                    "0"
                );

                console.log(
                    "PASS: Fresh Bike fixture has 1/1 seats and zero requests"
                );

                console.log(
                    "Controlled Bike details:",
                    ride
                );


                // ======================================
                // PHASE 2: EXPIRED AND CANCELLED RIDES
                // ======================================

                console.log(
                    "\n--- Phase 2: Expired and cancelled ride restrictions ---"
                );

                await login(PASSENGER_C);

                const existingC =
                    await findPassengerCard(ride);

                assert.strictEqual(
                    existingC,
                    null,
                    "Passenger C already has a Bike request"
                );

                await verifyRestriction(
                    EXPIRED_ID,
                    "Ride Expired",
                    "Expired ride"
                );

                await verifyRestriction(
                    CANCELLED_ID,
                    "Ride Unavailable",
                    "Cancelled ride"
                );


                // ======================================
                // PHASE 3: PASSENGER A REQUEST
                // ======================================

                console.log(
                    "\n--- Phase 3: Passenger A submits Bike request ---"
                );

                await login(PASSENGER_A);

                const emailA =
                    await getAccountEmail();

                const existingA =
                    await findPassengerCard(ride);

                assert.strictEqual(
                    existingA,
                    null,
                    "Passenger A already has a Bike request"
                );

                const historyBefore =
                    await openPassengerRequests();

                const countBefore =
                    historyBefore.length;

                await openRide(BIKE_ID);

                assert.deepStrictEqual(
                    await getRideInformation(),
                    ride
                );

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 1,
                        total: 1
                    }
                );

                const requestButton =
                    await visible(
                        buttonLocator(
                            "Request to Join"
                        )
                    );

                assert.strictEqual(
                    await requestButton.isEnabled(),
                    true
                );

                await clickElement(requestButton);

                await verifyText(
                    "✓ Request submitted successfully!"
                );

                await verifyText(
                    "Your request has been saved. Waiting for the host to respond."
                );

                console.log(
                    "PASS: Passenger A submitted Bike request"
                );

                const historyAfter =
                    await openPassengerRequests();

                assert.strictEqual(
                    historyAfter.length,
                    countBefore + 1,
                    "Exactly one new request must be created"
                );

                const pendingCard =
                    await findPassengerCard(
                        ride,
                        "PENDING"
                    );

                assert.ok(
                    pendingCard,
                    "New Bike request is not PENDING"
                );

                await verifyExactRequestPath(
                    pendingCard,
                    BIKE_ID
                );

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 1,
                        total: 1
                    },
                    "Pending request reduced seat availability"
                );

                console.log(
                    "PASS: New request is PENDING"
                );

                console.log(
                    "PASS: Pending request preserved seats 1/1"
                );


                // ======================================
                // PHASE 4: DUPLICATE PREVENTION
                // ======================================

                console.log(
                    "\n--- Phase 4: Duplicate request prevention ---"
                );

                await openRide(BIKE_ID);

                const duplicateButton =
                    await driver.findElements(
                        buttonLocator(
                            "Request to Join"
                        )
                    );

                if (
                    duplicateButton.length > 0 &&
                    await duplicateButton[0].isEnabled()
                ) {

                    await clickElement(
                        duplicateButton[0]
                    );

                    const message =
                        await visible(
                            By.xpath(
                                "//section[.//h2[normalize-space()='Interested in this ride?']]//p[contains(@class,'text-red-600')]"
                            )
                        );

                    const text =
                        await message.getText();

                    assert.strictEqual(
                        text,
                        "You have already requested to join this ride."
                    );

                    console.log(
                        "PASS: Exact duplicate rejection:",
                        text
                    );

                } else {

                    const section =
                        await visible(
                            By.xpath(
                                "//section[.//h2[normalize-space()='Interested in this ride?']]"
                            )
                        );

                    assert.ok(
                        /already|pending|request submitted|request sent|waiting/i
                            .test(await section.getText()),
                        "No existing-request indication"
                    );

                    console.log(
                        "PASS: Duplicate request action unavailable"
                    );
                }

                const duplicateHistory =
                    await openPassengerRequests();

                assert.strictEqual(
                    duplicateHistory.length,
                    countBefore + 1,
                    "Duplicate request increased history count"
                );

                const unchangedPending =
                    await findPassengerCard(
                        ride,
                        "PENDING"
                    );

                assert.ok(
                    unchangedPending,
                    "Original pending request disappeared"
                );

                await verifyExactRequestPath(
                    unchangedPending,
                    BIKE_ID
                );

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 1,
                        total: 1
                    }
                );

                console.log(
                    "PASS: Duplicate request prevented"
                );


                // ======================================
                // PHASE 5: HOST ACCEPTS PASSENGER A
                // ======================================

                console.log(
                    "\n--- Phase 5: Host acceptance ---"
                );

                await login(HOST);

                await openRide(BIKE_ID);

                await verifyRequestDisabled(
                    "Your Published Ride"
                );

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 1,
                        total: 1
                    }
                );

                await openBikeHostRequests(ride);

                await verifyHostSummary();

                assert.strictEqual(
                    await readSummary("Total Requests"),
                    1
                );

                assert.strictEqual(
                    await readSummary("Pending Requests"),
                    1
                );

                assert.strictEqual(
                    await readSummary("Accepted Requests"),
                    0
                );

                const hostRequest =
                    await findHostCard(
                        emailA,
                        ride
                    );

                assert.strictEqual(
                    await getStatus(hostRequest),
                    "PENDING"
                );

                assert.strictEqual(
                    await verifyHostCard(hostRequest),
                    1
                );

                const acceptedNow =
                    await processHostRequest(
                        emailA,
                        ride,
                        "ACCEPT"
                    );

                assert.strictEqual(
                    acceptedNow,
                    true,
                    "Fresh acceptance was not performed"
                );

                assert.strictEqual(
                    await readSummary("Total Requests"),
                    1
                );

                assert.strictEqual(
                    await readSummary("Pending Requests"),
                    0
                );

                assert.strictEqual(
                    await readSummary("Accepted Requests"),
                    1
                );

                await openRide(BIKE_ID);

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 0,
                        total: 1
                    },
                    "Bike ride should now be full"
                );

                console.log(
                    "PASS: Bike seat availability changed from 1/1 to 0/1"
                );

                const fullCard =
                    await findBikePublishedCard(ride);

                assert.strictEqual(
                    (
                        await getCardField(
                            fullCard,
                            "Available Seats"
                        )
                    ).replace(/\s/g, ""),
                    "0/1"
                );

                assert.strictEqual(
                    await getCardField(
                        fullCard,
                        "Total Requests"
                    ),
                    "1"
                );

                assert.strictEqual(
                    await getCardField(
                        fullCard,
                        "Pending Requests"
                    ),
                    "0"
                );

                console.log(
                    "PASS: Host published ride shows full capacity"
                );


                // ======================================
                // PHASE 6: FULL RIDE RESTRICTION
                // ======================================

                console.log(
                    "\n--- Phase 6: Full ride restriction ---"
                );

                await login(PASSENGER_C);

                const beforeFullCheck =
                    await findPassengerCard(ride);

                assert.strictEqual(
                    beforeFullCheck,
                    null
                );

                await verifyRestriction(
                    BIKE_ID,
                    "No Seats Available",
                    "Full ride"
                );

                const afterFullCheck =
                    await findPassengerCard(ride);

                assert.strictEqual(
                    afterFullCheck,
                    null,
                    "Passenger C acquired a request for the full ride"
                );

                console.log(
                    "PASS: Passenger C cannot request the full Bike ride"
                );


                // ======================================
                // PHASE 7: PASSENGER A ACCEPTED STATUS
                // ======================================

                console.log(
                    "\n--- Phase 7: Accepted passenger consistency ---"
                );

                await login(PASSENGER_A);

                const acceptedCard =
                    await findPassengerCard(
                        ride,
                        "ACCEPTED"
                    );

                assert.ok(
                    acceptedCard,
                    "Passenger A does not show ACCEPTED"
                );

                await verifyExactRequestPath(
                    acceptedCard,
                    BIKE_ID
                );

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 0,
                        total: 1
                    }
                );

                console.log(
                    "PASS: Passenger A sees ACCEPTED status"
                );

                console.log(
                    "PASS: Accepted passenger sees full seat availability"
                );


                // ======================================
                // PHASE 8: FINAL HOST CONSISTENCY
                // ======================================

                console.log(
                    "\n--- Phase 8: Final host consistency ---"
                );

                await login(HOST);

                await openRide(BIKE_ID);

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 0,
                        total: 1
                    }
                );

                await openBikeHostRequests(ride);

                await verifyHostSummary();

                assert.strictEqual(
                    await readSummary("Total Requests"),
                    1,
                    "Unexpected additional request created"
                );

                assert.strictEqual(
                    await readSummary("Pending Requests"),
                    0
                );

                assert.strictEqual(
                    await readSummary("Accepted Requests"),
                    1
                );

                const finalHostCard =
                    await findHostCard(
                        emailA,
                        ride
                    );

                assert.strictEqual(
                    await getStatus(finalHostCard),
                    "ACCEPTED"
                );

                assert.strictEqual(
                    await verifyHostCard(finalHostCard),
                    0
                );

                assert.strictEqual(
                    await cardButton(
                        finalHostCard,
                        "Accept Request"
                    ),
                    null
                );

                assert.strictEqual(
                    await cardButton(
                        finalHostCard,
                        "Reject Request"
                    ),
                    null
                );

                console.log(
                    "PASS: Exactly one accepted request persisted"
                );

                console.log(
                    "PASS: No duplicate or additional request created"
                );


                // ======================================
                // PHASE 9: ORIGINAL FIXTURE PRESERVATION
                // ======================================

                console.log(
                    "\n--- Phase 9: Original fixture preservation ---"
                );

                await openRide(RIDE_ID);

                assert.deepStrictEqual(
                    await getSeats(),
                    {
                        available: 4,
                        total: 4
                    },
                    "Original Car fixture seat state changed"
                );

                console.log(
                    "PASS: Original Car fixture preserved at 4/4 seats"
                );


                // ======================================
                // FINAL SUMMARY
                // ======================================

                console.log(
                    "\n--- TC-24 Final Summary ---"
                );

                console.log(
                    "PASS: Host cannot request own ride"
                );

                console.log(
                    "PASS: Successful passenger request submission"
                );

                console.log(
                    "PASS: Initial PENDING request status"
                );

                console.log(
                    "PASS: Pending request preserves seat availability"
                );

                console.log(
                    "PASS: Duplicate request prevention"
                );

                console.log(
                    "PASS: Host accepts passenger request"
                );

                console.log(
                    "PASS: Available seats reduced to zero"
                );

                console.log(
                    "PASS: Full ride restriction"
                );

                console.log(
                    "PASS: Expired ride restriction"
                );

                console.log(
                    "PASS: Cancelled ride restriction"
                );

                console.log(
                    "PASS: Restrictions persist after refresh"
                );

                console.log(
                    "PASS: Passenger and host status consistency"
                );

                console.log(
                    "PASS: Original Car fixture preserved"
                );

                console.log(
                    "\nFinal controlled fixture state:"
                );

                console.log(JSON.stringify({
                    fullRideId: BIKE_ID,
                    expiredRideId: EXPIRED_ID,
                    cancelledRideId: CANCELLED_ID,
                    availableSeats: 0,
                    totalSeats: 1,
                    totalRequests: 1,
                    pendingRequests: 0,
                    acceptedRequests: 1,
                    passengerA: "ACCEPTED",
                    passengerC: "NO REQUEST"
                }, null, 2));

                console.log(
                    "No new rides published"
                );

                console.log(
                    "TC-24 completed successfully"
                );
            }
        );

        // ======================================
        // TC-25 — PASSENGER REQUEST HISTORY
        // ======================================

        it(
            "TC-25: Should display passenger request history, statuses and appropriate controls",
            async function () {

                const combined = {
                    PENDING: 0,
                    ACCEPTED: 0,
                    REJECTED: 0,
                    CANCELLED: 0
                };

                const scenarios = [
                    {
                        account: PASSENGER_A,
                        expected: "CANCELLED"
                    },
                    {
                        account: PASSENGER_C,
                        expected: "REJECTED"
                    }
                ];

                const emails = [];
                let ride;

                // ==================================
                // PHASE 1: PASSENGER REQUEST HISTORY
                // ==================================

                for (const { account, expected } of scenarios) {

                    console.log(
                        `\n--- ${account.label} request history ---`
                    );

                    await login(account);

                    emails.push(
                        await getAccountEmail()
                    );

                    await openRide();

                    const currentRide =
                        await getRideInformation();

                    if (ride) {

                        assert.deepStrictEqual(
                            currentRide,
                            ride
                        );

                    } else {

                        ride = currentRide;
                    }

                    const counts =
                        await verifyPassengerHistory();

                    for (const status of VALID_STATUSES) {

                        combined[status] +=
                            counts[status];
                    }

                    const card =
                        await findPassengerCard(ride);

                    assert.ok(
                        card,
                        `${account.label} controlled request missing`
                    );

                    assert.strictEqual(
                        await getStatus(card),
                        expected
                    );

                    assert.strictEqual(
                        await cardButton(
                            card,
                            "Cancel Request"
                        ),
                        null,
                        `${expected} request must not allow cancellation`
                    );

                    await verifyPassengerCardPath(card);

                    console.log(
                        `PASS: ${account.label} status is ${expected}`
                    );

                    // Verify persistence after reloading history.

                    const refreshedCounts =
                        await verifyPassengerHistory();

                    assert.deepStrictEqual(
                        refreshedCounts,
                        counts
                    );

                    const refreshedCard =
                        await findPassengerCard(ride);

                    assert.ok(refreshedCard);

                    assert.strictEqual(
                        await getStatus(refreshedCard),
                        expected
                    );

                    assert.strictEqual(
                        await cardButton(
                            refreshedCard,
                            "Cancel Request"
                        ),
                        null
                    );

                    await verifyPassengerCardPath(
                        refreshedCard
                    );

                    console.log(
                        "PASS: Request history persists after reload"
                    );
                }

                assert.notStrictEqual(
                    normalize(emails[0]),
                    normalize(emails[1])
                );

                assert.ok(
                    combined.CANCELLED >= 1
                );

                assert.ok(
                    combined.REJECTED >= 1
                );

                console.log(
                    "\n--- Current passenger status coverage ---"
                );

                console.log(combined);

                // ==================================
                // PHASE 2: HOST-SIDE CONSISTENCY
                // ==================================

                console.log(
                    "\n--- Host-side consistency ---"
                );

                await login(HOST);

                await openRide();

                assert.deepStrictEqual(
                    await getRideInformation(),
                    ride
                );

                const seats = await getSeats();

                assert.deepStrictEqual(
                    seats,
                    {
                        available: 4,
                        total: 4
                    }
                );

                console.log(
                    "PASS: Restored seats remain 4/4"
                );

                await openControlledHostRequests(
                    ride
                );

                await verifyHostSummary();

                assert.strictEqual(
                    await readSummary("Total Requests"),
                    2
                );

                assert.strictEqual(
                    await readSummary("Pending Requests"),
                    0
                );

                assert.strictEqual(
                    await readSummary("Accepted Requests"),
                    0
                );

                await verifyText("1 rejected");

                // ==================================
                // PHASE 3: VERIFY INDIVIDUAL STATUSES
                // ==================================

                for (let i = 0; i < scenarios.length; i++) {

                    const hostCard =
                        await findHostCard(
                            emails[i],
                            ride
                        );

                    assert.strictEqual(
                        await getStatus(hostCard),
                        scenarios[i].expected
                    );

                    assert.strictEqual(
                        await verifyHostCard(hostCard),
                        4
                    );

                    assert.strictEqual(
                        await cardButton(
                            hostCard,
                            "Accept Request"
                        ),
                        null
                    );

                    assert.strictEqual(
                        await cardButton(
                            hostCard,
                            "Reject Request"
                        ),
                        null
                    );

                    console.log(
                        `PASS: Host sees ${scenarios[i].account.label} as ${scenarios[i].expected}`
                    );
                }

                // ==================================
                // FINAL EVIDENCE SUMMARY
                // ==================================

                console.log(
                    "\n--- TC-25 evidence scope ---"
                );

                console.log(
                    "Current run: history, summaries, terminal statuses, navigation and persistence."
                );

                console.log(
                    "Prior execution evidence required: PENDING/ACCEPTED history and confirmation dismissal (earlier TC-25), actual cancellation and seat restoration (TC-28)."
                );

                console.log(
                    "No new requests submitted or cancelled in this run."
                );

                console.log(
                    "TC-25 post-cancellation verification completed successfully"
                );
            }
        );

        // ======================================
        // TC-26 — HOST REQUEST MANAGEMENT
        // ======================================

        it(
            "TC-26: Should accept and reject passenger requests and update seat availability",
            async function () {

                // Read Passenger A's account email.

                await login(PASSENGER_A);

                const emailA =
                    await getAccountEmail();

                await openRide();

                const ride =
                    await getRideInformation();

                const cardA =
                    await findPassengerCard(
                        ride
                    );

                if (!cardA) {

                    console.log(
                        "BLOCKED: Passenger A request unavailable"
                    );

                    this.skip();
                }

                await verifyPassengerCardPath(
                    cardA
                );

                // Read Passenger C's account email.

                await login(PASSENGER_C);

                const emailC =
                    await getAccountEmail();

                const cardC =
                    await findPassengerCard(
                        ride
                    );

                if (!cardC) {

                    console.log(
                        "BLOCKED: Passenger C request unavailable"
                    );

                    this.skip();
                }

                await verifyPassengerCardPath(
                    cardC
                );

                assert.notStrictEqual(
                    normalize(emailA),
                    normalize(emailC)
                );

                // Login as the host.

                await login(HOST);

                await openRide();

                await verifyRequestDisabled(
                    "Your Published Ride"
                );

                const initialSeats =
                    await getSeats();

                console.log(
                    `Initial seats: ${initialSeats.available}/${initialSeats.total}`
                );

                await openControlledHostRequests(
                    ride
                );

                await verifyHostSummary();

                // Verify both controlled requests
                // before modifying either.

                const requestA =
                    await findHostCard(
                        emailA,
                        ride
                    );

                const requestC =
                    await findHostCard(
                        emailC,
                        ride
                    );

                const statusA =
                    await getStatus(requestA);

                const statusC =
                    await getStatus(requestC);

                assert.ok(
                    ["PENDING", "ACCEPTED"]
                        .includes(statusA)
                );

                assert.ok(
                    ["PENDING", "REJECTED"]
                        .includes(statusC)
                );

                // Accept Passenger A.

                const acceptedNow =
                    await processHostRequest(
                        emailA,
                        ride,
                        "ACCEPT"
                    );

                // Reject Passenger C.

                const rejectedNow =
                    await processHostRequest(
                        emailC,
                        ride,
                        "REJECT"
                    );

                // Verify final ride seats.

                await openRide();

                const finalSeats =
                    await getSeats();

                assert.strictEqual(
                    finalSeats.available,
                    initialSeats.available -
                        (acceptedNow ? 1 : 0)
                );

                console.log(
                    `Final seats: ${finalSeats.available}/${finalSeats.total}`
                );

                // Verify Passenger A's updated status.

                await login(PASSENGER_A);

                const acceptedCard =
                    await findPassengerCard(
                        ride,
                        "ACCEPTED"
                    );

                assert.ok(
                    acceptedCard,
                    "Passenger A does not show ACCEPTED"
                );

                await verifyPassengerCardPath(
                    acceptedCard
                );

                console.log(
                    "PASS: Passenger A sees ACCEPTED status"
                );

                // Verify Passenger C's updated status.

                await login(PASSENGER_C);

                const rejectedCard =
                    await findPassengerCard(
                        ride,
                        "REJECTED"
                    );

                assert.ok(
                    rejectedCard,
                    "Passenger C does not show REJECTED"
                );

                assert.strictEqual(
                    await cardButton(
                        rejectedCard,
                        "Cancel Request"
                    ),
                    null
                );

                await verifyPassengerCardPath(
                    rejectedCard
                );

                console.log(
                    "PASS: Passenger C sees REJECTED status"
                );

                if (
                    !acceptedNow ||
                    !rejectedNow
                ) {

                    console.log(
                        "BLOCKED: Fresh acceptance and rejection actions require new pending requests"
                    );

                    this.skip();
                }

                console.log(
                    "TC-26 completed successfully"
                );
            }
        );
    }
);