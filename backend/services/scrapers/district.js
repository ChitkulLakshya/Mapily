const BaseScraper = require('./baseScraper');

class DistrictScraper extends BaseScraper {
  constructor() {
    super('district');
  }

  async getOffers() {
    // District has no public offer feed, so there is nothing real to return.
    return [];
  }
}

module.exports = new DistrictScraper();
