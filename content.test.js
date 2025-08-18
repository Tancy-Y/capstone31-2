// content.test.js
import { jest } from '@jest/globals';
import {
    extractTweetContent,
    extractTweetId,
    parseStatNumber,
    checkVoteFrequency,
    getTwitterThemeMode,
    analyzeTweets,
    initializeStatistics
} from './content.js';

describe('Client-side functions', () => {
    // Mock DOM elements for testing
    beforeEach(() => {
        // Reset all mocks before each test
        jest.clearAllMocks();
        
        // Mock fetch response
        global.fetch.mockImplementation(() => 
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve([])
            })
        );

        // Setup DOM
        document.body.innerHTML = `
            <html data-color-mode="dark">
                <body style="background-color: rgb(0, 0, 0)">
                    <article>
                        <div data-testid="tweetText">Test tweet content</div>
                        <a href="/username/status/123456789"></a>
                    </article>
                </body>
            </html>
        `;
    });

    afterEach(() => {
        // Clean up DOM
        document.body.innerHTML = '';
    });

    test('analyzeTweets should handle API response', async () => {
        const mockData = [{
            twitterId: '123',
            newsStatus: 'Fake',
            areYouPro: true
        }];
        
        global.fetch.mockImplementationOnce(() => 
            Promise.resolve({
                ok: true,
                json: () => Promise.resolve(mockData)
            })
        );
        
        const result = await analyzeTweets();
        expect(result).toEqual({
            totalTweets: 1,
            newsStatusDistribution: { Fake: 1, 'Not-Fake': 0, Neutral: 0 },
            expertDistribution: {
                Fake: { true: 1, false: 0 },
                'Not-Fake': { true: 0, false: 0 },
                Neutral: { true: 0, false: 0 }
            }
        });
    });

    describe('extractTweetContent', () => {
        test('should extract tweet content correctly', () => {
            const tweet = document.querySelector('article');
            expect(extractTweetContent(tweet)).toBe('Test tweet content');
        });
    
        test('should return empty string if no content element', () => {
            const tweet = document.createElement('div');
            expect(extractTweetContent(tweet)).toBe('');
        });
    });

    describe('extractTweetId', () => {
        test('should extract tweet ID from href', () => {
            const tweet = document.querySelector('article');
            expect(extractTweetId(tweet)).toBe('123456789');
        });
    
        test('should return timestamp if no ID found', () => {
            const tweet = document.createElement('div');
            const result = extractTweetId(tweet);
            expect(result).toMatch(/^\d+$/);
        });
    });

    describe('parseStatNumber', () => {
        test('should parse regular numbers', () => {
            expect(parseStatNumber('123')).toBe(123);
            expect(parseStatNumber('1,234')).toBe(1234);
        });
    
        test('should parse K suffix', () => {
            expect(parseStatNumber('1K')).toBe(1000);
            expect(parseStatNumber('1.2k')).toBe(1200);
        });
    
        test('should parse M suffix', () => {
            expect(parseStatNumber('1M')).toBe(1000000);
            expect(parseStatNumber('1.5m')).toBe(1500000);
        });
    
        test('should handle invalid input', () => {
            expect(parseStatNumber('abc')).toBe(0);
            expect(parseStatNumber('')).toBe(0);
        });
    });

    describe('checkVoteFrequency', () => {
        const tweetId = '123';
        const userId = 'user1';

        test('should allow first two votes', () => {
            // First vote
            const result1 = checkVoteFrequency(tweetId, userId);
            expect(result1.allowed).toBe(true);

            // Second vote
            const result2 = checkVoteFrequency(tweetId, userId);
            expect(result2.allowed).toBe(true);
        });

        test('should enforce cooldown after two votes', () => {
            // First two votes
            checkVoteFrequency(tweetId, userId);
            checkVoteFrequency(tweetId, userId);
            
            // Third vote should be blocked
            const result = checkVoteFrequency(tweetId, userId);
            expect(result.allowed).toBe(false);
            expect(result.remainingSeconds).toBe(30);
        });

        test('should allow vote after cooldown', () => {
            // First two votes
            checkVoteFrequency(tweetId, userId);
            checkVoteFrequency(tweetId, userId);
            
            // Mock time passing by directly modifying the Date.now function
            const originalDateNow = Date.now;
            Date.now = jest.fn(() => originalDateNow() + 31000);
            
            const result = checkVoteFrequency(tweetId, userId);
            expect(result.allowed).toBe(true);
            
            // Restore original Date.now
            Date.now = originalDateNow;
        });
    });

    describe('getTwitterThemeMode', () => {
        test('should detect dark mode', () => {
            expect(getTwitterThemeMode()).toBe('dark');
        });
    
        test('should detect dim mode', () => {
            document.querySelector('html').setAttribute('data-color-mode', 'dim');
            expect(getTwitterThemeMode()).toBe('dim');
        });
    
        test('should detect light mode', () => {
            document.querySelector('html').removeAttribute('data-color-mode');
            expect(getTwitterThemeMode()).toBe('light');
        });
    });
});