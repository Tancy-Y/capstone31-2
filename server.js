import dotenv from 'dotenv';
dotenv.config();
import { MongoClient } from 'mongodb';
import express from 'express'
import cors from 'cors'
import bodyParser from 'body-parser';
import mongoose from 'mongoose';
import axios from 'axios';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import OpenAI from 'openai';
import { TwitterApi } from 'twitter-api-v2';


const app = express();

app.set('trust proxy', 1); 

// Update the CORS configuration
const corsOptions = {
  origin: ['https://x.com', 'https://twitter.com', 'chrome-extension://'],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 204
};

// Apply CORS configuration
app.use(cors(corsOptions));

// Add OPTIONS to the response of the pre-check request
app.options('*', cors(corsOptions));

// Ensure that appropriate CORS headers are added to the responses of all routes
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  res.header('Access-Control-Allow-Credentials', 'true');
  next();
});

app.use(bodyParser.json());

// MongoDB Connection
const URI = process.env.MONGO_URI
const client = new MongoClient(URI)
const database = client.db('web_extension')
const webs = database.collection("clicks")

mongoose.connect(process.env.MONGO_URI)
.then(() => console.log('Connected to MongoDB via Mongoose'))
.catch(err => console.error('Mongoose connection error:', err));

async function runMigration() {
  try {
      // Establish a database connection and wait for it to be fully opened
      await mongoose.connect(process.env.MONGO_URI, {
          useNewUrlParser: true,
          useUnifiedTopology: true,

          // Increase the retry timeout
          serverSelectionTimeoutMS: 10000 
      });

      // Explicitly wait for the connection to open event
      await new Promise(resolve => {
          mongoose.connection.once('open', resolve);
      });

      console.log('✅ Database connection established');

      // The correct way to obtain a database instance
      const db = mongoose.connection.db;

      // Check whether the set exists
      const collections = await db.listCollections({ name: 'twitter_data' }).toArray();
      const exists = collections.length > 0;

      if (!exists) {
          await db.createCollection('twitter_data');
          console.log('Created new collection: twitter_data');
      } else {
          console.log('Collection already exists');
      }

  } catch (error) {
      console.error('Migration failed:', error.message);
      process.exit(1);
  } finally {
      // It is recommended to comment out 'close()' in the production environment to maintain the connection
      // mongoose.connection.close();
  }
}

// Add exit processing
process.on('SIGINT', () => {
  console.log('\nGracefully shutting down...');
  mongoose.connection.close(() => {
      console.log('Database connection closed');
      process.exit(0);
  });
});

runMigration();


const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  profession: { type: String, required: true },
  twitterUsername: { type: String, required: true }, // Add this line
  persona: {
      description: String,
      credibilityScore: Number,
      activityLevel: String,
      votingTendency: String,
      topTopics: [String],
      lastUpdated: Date
  },
  twitterProfile: {
    id: String,
    name: String,
    username: String,
    description: String,
    location: String,
    url: String,
    followersCount: Number,
    followingCount: Number,
    tweetCount: Number,
    listedCount: Number,
    verified: Boolean,
    profileImageUrl: String,
    createdAt: Date,
    protected: Boolean,
    lastUpdated: Date
  },
  llmGenDescription: { type: String }, 
  createdAt: { type: Date, default: Date.now }
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);

const tokenSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now }
});

const Token = mongoose.model('Token', tokenSchema);

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

app.post('/register', async (req, res) => {
  try {
    const { username, email, password, twitterUsername } = req.body;
    
    if (!username || !email || !password || !twitterUsername) {
      return res.status(400).json({ error: 'Please provide your username, email address, password and Twitter username' });
    }
    
    const existingUser = await User.findOne({ 
      $or: [
        { username },
        { email },
        { twitterUsername }
      ] 
    });
    
    if (existingUser) {
      let errorField = '';
      if (existingUser.username === username) errorField = 'username';
      else if (existingUser.email === email) errorField = 'email address';
      else if (existingUser.twitterUsername === twitterUsername) errorField = 'Twitter username';
      
      return res.status(400).json({ error: `${errorField} has already been used` });
    }
    
    // Obtain the information of Twitter users
    const twitterUser = await rwClient.v2.userByUsername(twitterUsername, {
      "user.fields": ["id", "name", "username", "description", "profile_image_url"]
    });

    let profession = "Unknown"; // Default occupation
    let twitterDescription = twitterUser.data?.description || "";
    
    // If there is a Twitter description, use LLM to generate the profession
    // The following are the annotations for extracting prompts, and the following several prompts also have them. Something like this: prompt word: user's Twitter profile 
    if (twitterDescription) {
      try {
        // prompt word: user's Twitter profile
        const completion = await openai.chat.completions.create({
          model: "gpt-3.5-turbo",
          messages: [
            {
              role: "system",
              content: "You are an expert in career analysis. Based on the user's Twitter profile description, analyze and return the most likely career. Return only the career name, without any other text or explanation."
            },
            {
              role: "user",
              content: `Analyze this Twitter profile and return the most likely occupation:
              
              "${twitterDescription}"`
            }
          ],
          temperature: 0.3,
          max_tokens: 20
        });
        // prompt word: user's Twitter profile

        profession = completion.choices[0].message.content.trim();
        // Clear out possible punctuation marks
        profession = profession.replace(/^["']|["']$/g, '');
      } catch (error) {
        console.error('使用OpenAI分析职业时出错:', error);
        profession = "Unknown";
      }
    }

    const user = new User({ 
      username, 
      email, 
      password, 
      profession, // Use the generated occupation
      twitterUsername,
      llmGenDescription: '', // Initialize empty
      persona: {
        description: `New ${profession} user with no voting history yet`,
        credibilityScore: 50,
        activityLevel: 'New',
        votingTendency: 'Balanced',
        topTopics: [],
        lastUpdated: new Date()
      }
    });
    
    if (twitterUser.data) {
      user.twitterProfile = {
        id: twitterUser.data.id,
        name: twitterUser.data.name,
        username: twitterUser.data.username,
        description: twitterUser.data.description,
        profileImageUrl: twitterUser.data.profile_image_url,
        lastUpdated: new Date()
      };
    }

    await user.save();

    // Generate tokens
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); 
    
    await new Token({
      token,
      userId: user._id,
      expiresAt
    }).save();
    
    res.status(201).json({ 
      message: 'Registration successful',
      token,
      user: { 
        id: user._id,
        username: user.username,
        email: user.email,
        twitterUsername: user.twitterUsername,
        profession: user.profession,
        persona: user.persona
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/login', async (req, res) => {
  try {
    const { usernameOrEmail, password } = req.body;
    
    if (!usernameOrEmail || !password) {
      return res.status(400).json({ error: 'Please provide the username/邮箱和密码' });
    }
    
    const user = await User.findOne({
      $or: [{ username: usernameOrEmail }, { email: usernameOrEmail }]
    });
    
    if (!user) {
      return res.status(401).json({ error: 'The username or password is incorrect' });
    }
    
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'The username or password is incorrect' });
    }
    
    // Generate a new token
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); 
    
    await new Token({
      token,
      userId: user._id,
      expiresAt
    }).save();
    
    res.json({ 
      message: 'Login successful',
      token,
      user: { 
        id: user._id,
        username: user.username,
        email: user.email,
        twitterUsername: user.twitterUsername
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

const authenticate = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'No authentication token was provided' });
        }

        // Find the token (Allow expired tokens to be used for refreshing)
        const tokenDoc = await Token.findOne({ token })
            .populate({
                path: 'userId',
                select: 'username email profession persona llmGenDescription twitterUsername'
            });
        
        if (!tokenDoc) {
            return res.status(401).json({ error: 'Invalid token' });
        }
        
        // Check whether it has expired.
        if (tokenDoc.expiresAt < new Date()) {
            return res.status(401).json({ 
                error: 'The token has expired',
                shouldRefresh: true
            });
        }
        
        req.user = tokenDoc.userId;
        next();
    } catch (error) {
        console.error('Authentication error:', error);
        res.status(401).json({ error: 'Authentication failed' });
    }
};

app.post('/logout', authenticate, async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    await Token.deleteOne({ token });
    res.json({ message: 'logout successful' });
  } catch (error) {
    console.error('logout error:', error);
    res.status(500).json({ error: 'logout failed' });
  }
});

setInterval(async () => {
  try {
    await Token.deleteMany({ expiresAt: { $lt: new Date() } });
    console.log('Expired tokens have been cleared');
  } catch (error) {
    console.error('Clear the token error:', error);
  }
}, 24 * 60 * 60 * 1000); 


const userRequestSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  lastRequest: { type: Date, default: Date.now }
});
const UserRequest = mongoose.model('UserRequest', userRequestSchema);


const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 100000000, 
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  validate: { 
    trustProxy: false, 
    xForwardedForHeader: false 
  }
});

// Apply to all API routes
app.use(apiLimiter);

// Custom IP extraction function
const customKeyGenerator = (req) => {
  // Use the last IP (the IP closest to the client) in the production environment
  // Use direct IP in the development environment
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded 
    ? forwarded.split(',').pop().trim() 
    : req.ip;
  return ip;
};

// The Tweet Schema and routing remain unchanged
const tweetSchema = new mongoose.Schema({
    whoAreYou: String,
    newsStatus: String,
    tweetId: String, 
    timestamp: { type: Date, default: Date.now },
});

const Tweet = mongoose.model('Tweet', tweetSchema, 'clicks');

// A new Twitter data analysis model has been added
const twitterDataSchema = new mongoose.Schema({
  twitterId: { type: String, required: true},       
  twitterContext: String,                                       
  twitterAuthor: String,                                     
  twitterAuthorId: String,                                   
  twitterReplyCount: { type: Number, default: 0 },         
  twitterRepostCount: { type: Number, default: 0 },            
  twitterLikesCount: { type: Number, default: 0 },              
  twitterViews: { type: Number, default: 0 },                   
  twitterUrl: String,                                          
  newsStatus: { type: String, enum: ['Fake', 'Not-Fake', 'Neutral'] }, 
  areYouPro: Boolean, 
  llmQuestion: String, 
  topic: { type: String }, 
  keywords: { type: [String] },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, 
  username: String,                               
  userCredibilityScore: { type: Number, default: 0 },
  profession: { type: String },
  time: { type: Date, default: Date.now },                       
  llmGenDescription: { type: String },
  twitterProfileDescription: { type: String }                    
}, {
  timestamps: true, 
  collection: 'twitter_data' 
});

// Create a model
const TwitterData = mongoose.model('TwitterData', twitterDataSchema);



// Custom user request restriction middleware (using custom IP extraction)
const userRequestLimiter = async (req, res, next) => {
  try {
    const userId = customKeyGenerator(req); 
    
    let userRequest = await UserRequest.findOne({ userId });
    const now = new Date();
    
    if (!userRequest) {
      userRequest = new UserRequest({ userId, count: 1, lastRequest: now });
      await userRequest.save();
      return next();
    }
    
    const dailyLimit = 100000000;
    
    if (userRequest.lastRequest.toDateString() === now.toDateString()) {
      if (userRequest.count >= dailyLimit) {
        return res.status(429).json({ 
          error: 'Daily request limit exceeded', 
          limit: dailyLimit,
          remaining: 0
        });
      }
      
      userRequest.count += 1;
      userRequest.lastRequest = now;
      await userRequest.save();
      
      res.set('X-RateLimit-Remaining', dailyLimit - userRequest.count);
    } else {
      userRequest.count = 1;
      userRequest.lastRequest = now;
      await userRequest.save();
      
      res.set('X-RateLimit-Remaining', dailyLimit - 1);
    }
    
    next();
  } catch (error) {
    console.error('Error in rate limiting:', error);
    next();
  }
};

// The routing definition remains unchanged
app.get("/", (req,res) => res.json('Here is the get route'))

app.get('/addTweet', userRequestLimiter, async (req, res) => {
    try {
      const tweets = await Tweet.find();
      res.json(tweets);
    } catch (error) {
      res.status(500).send('Error fetching tweets');
    }
});

app.post('/addTweet', userRequestLimiter, async (req, res) => {
    console.log('Received data:', req.body);
    
    try {
        // Convert the old format data to the new TwitterData model format
        const twitterData = new TwitterData({
            twitterId: req.body.tweetId,
            twitterContext: req.body.twitterContext || "",
            twitterAuthor: req.body.twitterAuthor || "",
            twitterAuthorId: req.body.twitterAuthorId || "",
            twitterReplyCount: req.body.twitterReplyCount || 0,
            twitterRepostCount: req.body.twitterRepostCount || 0,
            twitterLikesCount: req.body.twitterLikesCount || 0,
            twitterViews: req.body.twitterViews || 0,
            twitterUrl: req.body.twitterUrl || "",
            newsStatus: req.body.newsStatus,
            areYouPro: req.body.whoAreYou === 'yes',
            llmQuestion: req.body.profession || ""
        });
        
        await twitterData.save();
        
        // To maintain backward compatibility, it is also saved to the original Tweet collection
        const newTweet = new Tweet({ 
            whoAreYou: req.body.whoAreYou, 
            newsStatus: req.body.newsStatus, 
            tweetId: req.body.tweetId 
        });
        await newTweet.save();
        
        console.log('Data saved to database');
        res.status(200).send('Tweet saved successfully');
    } catch (error) {
        console.error('Error saving data:', error);
        res.status(500).send('Error saving tweet');
    }
});

const twitterClient = new TwitterApi({
  appKey: process.env.API_Key,
  appSecret: process.env.API_Key_Secret,
  accessToken: process.env.Access_Token,
  accessSecret: process.env.Access_Token_Secret
});

const rwClient = twitterClient.readWrite;

const twitterRawDataSchema = new mongoose.Schema({
  tweetId: { type: String, required: true, unique: true },
  rawData: { type: Object, required: true }, // Stores the complete Twitter API response
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true,
  collection: 'twitter_raw_data'
});

const TwitterRawData = mongoose.model('TwitterRawData', twitterRawDataSchema);

app.post('/fetchAndStoreTweet', userRequestLimiter, authenticate, async (req, res) => {
  try {
    const { tweetId } = req.body;
    
    if (!tweetId) {
      return res.status(400).json({ error: 'Tweet ID is required' });
    }

    // First check if we already have this tweet in our database
    const existingTweet = await TwitterRawData.findOne({ tweetId });
    if (existingTweet) {
      return res.json({
        message: 'Tweet already exists in database',
        tweetId,
        exists: true,
        data: existingTweet
      });
    }

    // Fetch tweet data from Twitter API
    const tweetData = await rwClient.v2.singleTweet(tweetId, {
      "tweet.fields": [
        "created_at", "text", "author_id", "conversation_id", 
        "public_metrics", "entities", "context_annotations",
        "attachments", "referenced_tweets", "in_reply_to_user_id"
      ],
      "user.fields": [
        "name", "username", "description", "verified",
        "public_metrics", "profile_image_url"
      ],
      "media.fields": [
        "url", "preview_image_url", "type", "width", "height"
      ],
      "expansions": [
        "author_id", "attachments.media_keys", 
        "referenced_tweets.id", "referenced_tweets.id.author_id"
      ]
    });

    // Store the raw tweet data in our new collection
    const newRawTweet = new TwitterRawData({
      tweetId,
      rawData: tweetData
    });

    await newRawTweet.save();

    res.json({
      message: 'Tweet data fetched and stored successfully',
      tweetId,
      data: tweetData
    });

  } catch (error) {
    console.error('Error fetching/storing tweet:', error);
    
    // Handle Twitter API specific errors
    if (error.code === 34) {
      return res.status(404).json({ error: 'Tweet not found' });
    }
    if (error.code === 88) {
      return res.status(429).json({ error: 'Twitter API rate limit exceeded' });
    }

    res.status(500).json({ 
      error: 'Error fetching or storing tweet data',
      details: error.message 
    });
  }
});

async function processTweetData(tweetId) {
  try {
    // Get the raw tweet data from our collection
    const rawTweet = await TwitterRawData.findOne({ tweetId });
    if (!rawTweet) {
      throw new Error('Tweet not found in database');
    }

    const tweet = rawTweet.rawData.data;
    const includes = rawTweet.rawData.includes || {};
    
    // Extract basic tweet information
    const processedData = {
      tweetId: tweet.id,
      text: tweet.text,
      createdAt: tweet.created_at,
      authorId: tweet.author_id,
      conversationId: tweet.conversation_id,
      publicMetrics: tweet.public_metrics,
      entities: tweet.entities || {},
      contextAnnotations: tweet.context_annotations || [],
      language: tweet.lang || 'en',
      possiblySensitive: tweet.possibly_sensitive || false,
      source: tweet.source || ''
    };

    // Add author information if available
    if (includes.users && includes.users.length > 0) {
      const author = includes.users.find(u => u.id === tweet.author_id);
      if (author) {
        processedData.author = {
          name: author.name,
          username: author.username,
          description: author.description,
          verified: author.verified,
          followersCount: author.public_metrics?.followers_count || 0,
          followingCount: author.public_metrics?.following_count || 0,
          profileImageUrl: author.profile_image_url
        };
      }
    }

    // Add media information if available
    if (includes.media && includes.media.length > 0) {
      processedData.media = includes.media.map(m => ({
        type: m.type,
        url: m.url || m.preview_image_url,
        width: m.width,
        height: m.height
      }));
    }

    // Add referenced tweets if available
    if (includes.tweets && includes.tweets.length > 0) {
      processedData.referencedTweets = includes.tweets.map(t => ({
        id: t.id,
        text: t.text,
        authorId: t.author_id,
        type: t.referenced_tweets?.[0]?.type || 'unknown'
      }));
    }

    return processedData;
  } catch (error) {
    console.error('Error processing tweet data:', error);
    throw error;
  }
}
app.get('/tweet/:id', userRequestLimiter, async (req, res) => {
  try {
    const processedData = await processTweetData(req.params.id);
    res.json(processedData);
  } catch (error) {
    res.status(500).json({ 
      error: 'Error processing tweet data',
      details: error.message 
    });
  }
});



// openai
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

app.post('/analyzeTweet', userRequestLimiter, authenticate, async (req, res) => {
  try {
    const { content, debug, twitterDescription } = req.body;
    
    console.log('Twitter Description from request:', twitterDescription); 
    
    // The first prompt: Generate the first four lines of content
    // prompt word: tweets contents analysis
    const firstCompletion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a content analysis expert. Your task is to analyze text content and identify what domain or field this content most likely belongs to. Additionally, summarize its **main topic** in one short phrase, extract **at least two relevant keywords** based on the domain or subject it discusses, and generate a detailed user profile description in 50 words or less only based on the topic and keywords. Format your output as follows: the first line should contain only one domain/field, the second line should contain the main topic, the third line should contain at least two relevant keywords separated by commas, and the fourth line should contain the generated user profile description focusing on their familiarity with this domain. If the tweet involves multiple areas, extract more keywords. Do not include hashtags or URLs, 'Domain: ', 'Topic:', 'Keywords:', or 'Description:' in the output. If the tweet is too short or vague to determine a topic or keywords, say in the keywords output None, and say in the topic output: this.`
        },
        {
          role: "user",
          content: `Analyze this content and determine what domain or field this content most likely belongs to:

"${content}"

Please provide your analysis.`
        }
      ],
      temperature: 0.3,
      max_tokens: 150,
      stream: false
    });
    // prompt word: tweets contents analysis

    // Obtain the result of the first prompt
    const firstOutput = firstCompletion.choices[0].message.content;
    const lines = firstOutput.split('\n').map(item => item.trim());

    //  Determine whether the twitterDescription is empty
    const isTwitterDescriptionEmpty = !twitterDescription || twitterDescription.trim() === '';

    let twitterProfileDescription;
    if (!isTwitterDescriptionEmpty) {
      // If the twitterDescription is not empty, send the second prompt
      // prompt word: twitter description
      const secondCompletion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are a content analysis expert. Your task is to generate a brief description (about 25 words) based on the user's Twitter profile description. The description should be concise and informative.`
          },
          {
            role: "user",
            content: `Generate a brief description based on this Twitter profile:

"${twitterDescription}"

Please provide a concise description.`
          }
        ],
        temperature: 0.3,
        max_tokens: 50,
        stream: false
      });
      // prompt word: twitter description

      twitterProfileDescription = secondCompletion.choices[0].message.content.trim();
    } else {
      // If twitterDescription is empty, use the default description
      twitterProfileDescription = "(The user's profile is empty, so this description is based solely on public activity.)";
    }

    const extractedProfession = lines[0] || 'unknown profession';
    const topic = lines[1] || 'this';
    const keywordsString = lines[2] || '';
    const keywords = keywordsString ? keywordsString.split(',').map(k => k.trim()) : [];
    const llmGenDescription = lines[3] || '';

    // If detailed information is requested, add the original response
    if (debug) {
      res.json({ 
        profession: extractedProfession,
        topic,
        keywords: keywords,
        rawResponse: firstCompletion,
        originalContent: content.substring(0, 100) + '...',
        extractedProfession: extractedProfession,
        llmGenDescription
      });
    } else {
      res.json({ 
        profession: extractedProfession,
        topic,
        keywords,
        llmGenDescription,
        twitterProfileDescription
      }); 
    }
  } catch (error) {
    console.error('An error occurred when analyzing tweets using OpenAI:', error);
    console.error('Full error object:', JSON.stringify(error, null, 2));
    res.json({ 
      profession: 'unknown profession',
      error: error.message
    });
  }
});

// Save Twitter data analysis data
app.post('/saveTwitterData', userRequestLimiter, authenticate, async (req, res) => {
  try {
    // 1. Obtain user information from the authentication middleware
    const { _id: userId, username } = req.user;

    const user = await User.findById(userId);
    if (!user.persona) {
            user.persona = {
                description: `New ${user.profession} user with no voting history yet`,
                credibilityScore: 50,
                activityLevel: 'New',
                votingTendency: 'Balanced',
                topTopics: [],
                lastUpdated: new Date()
            };
            await user.save();
        }


    const userCredibilityScore = user.persona?.credibilityScore || 0;

    // 2. Verify the request data
    const requiredFields = [
      'twitterId', 
      'newsStatus',
      'areYouPro'
    ];
    
    const missingFields = requiredFields.filter(field => !req.body[field]);
    if (missingFields.length > 0) {
      return res.status(400).json({
        error: 'Missing required fields',
        missingFields
      });
    }

    // 3. Verify the value of the newsStatus enumeration
    const validStatuses = ['Fake', 'Not-Fake', 'Neutral'];
    if (!validStatuses.includes(req.body.newsStatus)) {
      return res.status(400).json({
        error: 'Invalid newsStatus value',
        validValues: validStatuses
      });
    }

    // 4. Build and save the data object
    const twitterData = new TwitterData({
      // The fields obtained from the request body
      twitterId: req.body.twitterId,
      twitterContext: req.body.twitterContext || '',
      twitterAuthor: req.body.twitterAuthor || '',
      twitterAuthorId: req.body.twitterAuthorId || '',
      twitterReplyCount: req.body.twitterReplyCount || 0,
      twitterRepostCount: req.body.twitterRepostCount || 0,
      twitterLikesCount: req.body.twitterLikesCount || 0,
      twitterViews: req.body.twitterViews || 0,
      twitterUrl: req.body.twitterUrl || '',
      newsStatus: req.body.newsStatus,
      areYouPro: req.body.areYouPro,
      llmQuestion: req.body.llmQuestion || 'professional',
      
      // New field add
      topic: req.body.topic || '', 
      keywords: req.body.keywords || [], 
      llmGenDescription: req.body.llmGenDescription || '', 
      twitterProfileDescription: req.body.twitterProfileDescription || '', 
      
      // Associated user information
      userId,
      username,
      userCredibilityScore,
      // Automatically generated fields
      profession: user.profession,
      time: new Date()
    });

    // 5. Save to the database
    await twitterData.save();

     // 5.1 Save to the user database
    if (req.body.llmGenDescription) {
      const updateResult = await User.updateOne(
        { username: username },
        { $set: { llmGenDescription: req.body.llmGenDescription } }
      );
    
      if (updateResult.matchedCount === 0 || updateResult.modifiedCount === 0) {
        console.warn(`user data set ${username} llmGenDescription updata failed`);
        await User.findOneAndUpdate(
          { username: username },
          { llmGenDescription: req.body.llmGenDescription },
          { overwrite: false, new: true }
        );
      }
    }

    // 6. Return a successful response
    res.status(201).json({ 
      message: 'Twitter data saved successfully',
      data: {
        twitterId: twitterData.twitterId,
        savedAt: twitterData.createdAt,
        user: {
          id: userId,
          username
        }
      }
    });

  } catch (error) {
    console.error('Error saving Twitter data:', error);

    if (error.name === 'TokenExpiredError' || error.message.includes('jwt expired')) {
            return res.status(401).json({ 
                error: 'Token expired',
                shouldRefresh: true
            });
        }

    // Handle the duplicate key error in MongoDB
    if (error.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate data',
        message: 'This tweet data already exists for the user'
      });
    }

    // Handle verification errors
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        error: 'Validation failed',
        details: errors
      });
    }

    // Other server errors
    res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// Obtain Twitter data analysis data
app.get('/twitterData', userRequestLimiter, async (req, res) => {
  try {
      const twitterData = await TwitterData.find().sort({ time: -1 });
      res.json(twitterData);
  } catch (error) {
      res.status(500).json({ error: 'Error fetching Twitter data' });
  }
});

// Obtain the voting records of users
app.get('/userVotes', authenticate, async (req, res) => {
  try {
    // Obtain the most recent 10 user voting records and arrange them in reverse chronological order
    const votes = await TwitterData.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('twitterContext newsStatus areYouPro createdAt');
    
    res.json(votes);
  } catch (error) {
    console.error('Error fetching user votes:', error);
    res.status(500).json({ error: 'Error fetching user vote history' });
  }
});

// Add this route to server.js
app.get('/user', authenticate, async (req, res) => {
    try {
    const user = await User.findById(req.user._id).select('-password -__v');
    res.json(user); 
  } catch (error) {
    res.status(500).json({ error: 'Error fetching user profile' });
  }
});

app.post('/updatePersona', authenticate, async (req, res) => {
  try {
    const { description, credibilityScore, activityLevel, votingTendency, topTopics } = req.body;
    
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { 
        $set: { 
          'persona.description': description,
          'persona.credibilityScore': credibilityScore,
          'persona.activityLevel': activityLevel,
          'persona.votingTendency': votingTendency,
          'persona.topTopics': topTopics,
          'persona.lastUpdated': new Date()
        }
      },
      { new: true }
    );
    
    res.json({ 
      message: 'Persona updated successfully',
      persona: updatedUser.persona
    });
  } catch (error) {
    console.error('Error updating persona:', error);
    res.status(500).json({ error: 'Failed to update persona' });
  }
});

app.post('/updateLlmDescription', authenticate, async (req, res) => {
  try {
    const { description } = req.body;
    
    if (!description) {
      return res.status(400).json({ error: 'Description is required' });
    }
    
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { llmGenDescription: description } },
      { new: true }
    );
    
    res.json({ 
      message: 'LLM description updated successfully',
      description: updatedUser.llmGenDescription
    });
  } catch (error) {
    console.error('Error updating LLM description:', error);
    res.status(500).json({ error: 'Failed to update description' });
  }
});

app.get('/userCredibilityHistory', authenticate, async (req, res) => {
  try {
    const history = await TwitterData.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select('userCredibilityScore createdAt newsStatus areYouPro');
    
    res.json(history);
  } catch (error) {
    console.error('Error fetching user credibility history:', error);
    res.status(500).json({ error: 'Error fetching credibility history' });
  }
});

app.post('/fetchTwitterProfile', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user || !user.twitterUsername) {
      return res.status(400).json({ error: 'User not found or Twitter username not set' });
    }

    // Obtain user profiles using the Twitter API
    const twitterUser = await rwClient.v2.userByUsername(user.twitterUsername, {
      "user.fields": [
        "id", "name", "username", "description", "location", "url",
        "profile_image_url", "public_metrics", "verified", "created_at",
        "protected"
      ]
    });

    if (!twitterUser.data) {
      return res.status(404).json({ error: 'Twitter user not found' });
    }

    // Update user profiles
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          twitterProfile: {
            id: twitterUser.data.id,
            name: twitterUser.data.name,
            username: twitterUser.data.username,
            description: twitterUser.data.description,
            location: twitterUser.data.location,
            url: twitterUser.data.url,
            followersCount: twitterUser.data.public_metrics?.followers_count || 0,
            followingCount: twitterUser.data.public_metrics?.following_count || 0,
            tweetCount: twitterUser.data.public_metrics?.tweet_count || 0,
            listedCount: twitterUser.data.public_metrics?.listed_count || 0,
            verified: twitterUser.data.verified || false,
            profileImageUrl: twitterUser.data.profile_image_url,
            createdAt: twitterUser.data.created_at,
            protected: twitterUser.data.protected || false,
            lastUpdated: new Date()
          }
        }
      },
      { new: true }
    );

    res.json({
      message: 'Twitter profile fetched and saved successfully',
      profile: updatedUser.twitterProfile
    });

  } catch (error) {
    console.error('Error fetching Twitter profile:', error);
    
    // Handle specific errors of the Twitter API
    if (error.code === 34) {
      return res.status(404).json({ error: 'Twitter user not found' });
    }
    if (error.code === 88) {
      return res.status(429).json({ error: 'Twitter API rate limit exceeded' });
    }

    res.status(500).json({ 
      error: 'Error fetching Twitter profile',
      details: error.message 
    });
  }
});

app.get('/twitterProfile', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user || !user.twitterProfile) {
      return res.status(404).json({ error: 'Twitter profile not found' });
    }

    res.json(user.twitterProfile);
  } catch (error) {
    console.error('Error fetching Twitter profile:', error);
    res.status(500).json({ error: 'Error fetching Twitter profile' });
  }
});

//Obtain the profession and credibilityScore
app.post('/userBatchInfo', async (req, res) => {
  try {
    const { usernames } = req.body;

    if (!Array.isArray(usernames) || usernames.length === 0) {
      return res.status(400).json({ error: 'Invalid or empty usernames array' });
    }

    // Query user data (including persona and llmGenDescription)
    const users = await User.find({ username: { $in: usernames } })
      .select('username profession persona llmGenDescription');

    // Format the response data
    const response = users.map(user => ({
      username: user.username,
      profession: user.profession || 'Unknown',
      credibilityScore: user.persona?.credibilityScore || 0,
      description: user.persona?.description || 'No persona description', 
      llmGenDescription: user.llmGenDescription || 'No LLM description'
    }));

    res.json(response);
  } catch (err) {
    console.error('Error in /userBatchInfo:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Obtain the username from the query parameters
app.get('/userDetail', authenticate, async (req, res) => {
    const { username } = req.query; 
    try {
        // add twitterProfile. The description
        const user = await User.findOne({ username }).select('persona.description llmGenDescription twitterProfile.description'); 
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            personaDescription: user.persona?.description !== undefined 
            ? user.persona.description 
            : 'No persona description available',
            llmGenDescription: user.llmGenDescription || 'No LLM description available',
            twitterDescription: user.twitterProfile?.description || '(The user\'s profile is empty, so this description is based solely on public activity.)'
        });
    } catch (error) {
        console.error('Error fetching user details:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Add refresh token endpoints
app.post('/refreshToken', async (req, res) => {
    try {
        const oldToken = req.headers.authorization?.split(' ')[1];
        if (!oldToken) {
            return res.status(401).json({ error: 'No token provided' });
        }

        // Verify the old token
        const tokenDoc = await Token.findOne({ token: oldToken });
        if (!tokenDoc) {
            return res.status(401).json({ error: 'Invalid token' });
        }

        // Delete the old token
        await Token.deleteOne({ token: oldToken });

        // Generate a new token
        const newToken = generateToken();
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); 
        
        await new Token({
            token: newToken,
            userId: tokenDoc.userId,
            expiresAt: expiresAt
        }).save();
        
        res.json({ 
            token: newToken,
            expiresAt: expiresAt.toISOString()
        });
    } catch (error) {
        console.error('Token refresh error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Add a function to check the validity of the token on the client side
async function checkTokenValidity() {
    const { authToken } = await chrome.storage.local.get('authToken');
    if (!authToken) return false;
    
    try {
        const response = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/user', {
            headers: {
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (response.ok) {
            return true;
        } else if (response.status === 401) {
            // Try to refresh the token
            const refreshResponse = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/refreshToken', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                }
            });
            
            if (refreshResponse.ok) {
                const { token: newToken } = await refreshResponse.json();
                await chrome.storage.local.set({ authToken: newToken });
                return true;
            }
        }
        return false;
    } catch (error) {
        console.error('An error occurred while checking the validity of the token:', error);
        return false;
    }
}

// Start Server
const PORT = process.env.PORT;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
